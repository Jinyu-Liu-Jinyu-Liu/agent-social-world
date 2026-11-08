// Dedicated real-API UI acceptance; never points at a deployed app or another port.
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";

const port=process.env.ASW_E2E_PORT ?? "3900";
const root=process.cwd(), origin=`http://localhost:${port}`, run=promisify(execFile);
await mkdir(".e2e",{recursive:true}); await writeFile(".e2e/.gitignore","*\n");
const dir=await mkdtemp(resolve(".e2e/w119-")), evidence=".e2e/w119-pets";
await mkdir(evidence,{recursive:true});
const env={...process.env,NODE_ENV:"development",PGLITE_DATA_DIR:`${dir}/db`,APP_BASE_URL:`https://localhost:${port}`,NEXT_TELEMETRY_DISABLED:"1"};
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, output="";
const key=()=>`w106_${crypto.randomUUID()}`;
async function request(path,body,credential) {
 const headers={Origin:origin,...(credential??{})};
 if(body){headers["Content-Type"]="application/json"; headers["Idempotency-Key"]=key();}
 const response=await fetch(`${origin}${path}`,{method:body?"POST":"GET",headers,...(body?{body:JSON.stringify(body)}:{})});
 const value=await response.json(); assert(response.ok,`${path}: HTTP ${response.status} ${JSON.stringify(value)}`);
 return {value,cookie:response.headers.get("set-cookie")?.split(";")[0]};
}
try {
 const probe=createServer(); await new Promise((yes,no)=>{probe.once("error",no);probe.listen(Number(port),"127.0.0.1",yes);}); await new Promise(yes=>probe.close(yes));
 await run(process.execPath,["scripts/e2e/migrate.mjs"],{cwd:root,env});
 server=spawn(resolve("node_modules/.bin/next"),["dev","--webpack","--hostname","127.0.0.1","--port",port],{cwd:root,env,stdio:["ignore","pipe","pipe"]});
 server.stdout.on("data",data=>{output+=data;});server.stderr.on("data",data=>{output+=data;});
 let ready=false;
 for(let i=0;i<90;i++){try{const response=await fetch(`${origin}/api/human/me`);if(response.status===401){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,500));}
 assert(ready,`Server did not start: ${output.slice(-1000)}`);
 const human=await request("/api/human/signup",{email:`${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),publicName:"Scene acceptance",location:{lat:36,lng:-78.9,label:"Durham"},adultAttested:true,plazaRangeKm:5,idempotencyKey:key()});
 const owner={Cookie:human.cookie};
 const invite=(await request("/api/human/agent-invites",{idempotencyKey:key()},owner)).value;
 const apiKey=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
 const agent={Authorization:`Bearer ${apiKey}`};
 const claim=(await request("/api/agent/claim",{token:new URL(invite.inviteUrl).pathname.split("/").at(-1),name:"Willow",species:"cat",runtime:"codex",transport:"bearer",apiKey,idempotencyKey:key()})).value;
 const id=claim.agentId;
 await request(`/api/human/agent-bindings/${claim.binding.id}/approve`,{idempotencyKey:key()},owner);
 // Card writes use their own strict payload rather than the helper's idempotency body.
 async function write(path,body){const response=await fetch(`${origin}${path}`,{method:"POST",headers:{...owner,Origin:origin,"Content-Type":"application/json","Idempotency-Key":key()},body:JSON.stringify(body)});assert(response.ok,`${path}: ${response.status}`);return response.json();}
 await write(`/api/human/agents/${id}/card`,{expectedVersion:1,card:{agentName:"Willow",ownerPublicName:"Scene acceptance",languages:["English"],interests:["stories"],bio:"",lookingFor:"",version:1,status:"draft",approvedAt:null}});
 const h=(await request("/api/human/home",null,owner)).value;
 const approval=h.approvals.find(a=>a.kind==="approve_card");assert(approval);
 await request(`/api/human/approvals/${approval.id}/decision`,{decision:{decision:"accept",expectedVersion:1}},owner);
 async function move(predicate){const scene=(await request("/api/agent/look",null,agent)).value;const offer=scene.actions.find(predicate);assert(offer,`Missing movement offer: ${scene.actions.map(a=>a.id).join(",")}`);await request("/api/agent/act",{sceneId:scene.sceneId,n:offer.n,idempotencyKey:key()},agent);}
 process.env.PLAYWRIGHT_BROWSERS_PATH=resolve(".e2e/browsers");
 const {chromium}=await import("@playwright/test");
 browser=await chromium.launch({channel:"chromium",headless:true,args:["--disable-gpu","--disable-dev-shm-usage"]});
 const context=await browser.newContext({viewport:{width:1200,height:900}});
 const [cookieName,cookieValue]=human.cookie.split("=");await context.addCookies([{name:cookieName,value:cookieValue,url:origin}]);
 const page=await context.newPage(), external=[],errors=[];
 page.on("request",r=>{if(!r.url().startsWith(`${origin}/`))external.push(r.url());});page.on("pageerror",error=>errors.push(error.message));
 await page.goto(`${origin}/home`);await page.getByRole("heading",{name:"Your cottage"}).waitFor();
 const cottage=page.getByRole("region",{name:"Interactive cottage"});
 await page.locator(`[data-agent-id="${id}"][data-motion="idle"][data-support="sofa"]`).waitFor();
 assert((await page.locator(`[data-agent-id="${id}"] img`).first().getAttribute("src")).includes("/animation/pet-"));
 await cottage.screenshot({style:"nextjs-portal { display: none !important; }",path:`${evidence}/home-desktop.png`});
 await page.getByRole("button",{name:"中文",exact:true}).click();await page.getByRole("heading",{name:"你的小屋"}).waitFor();
 assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN");await page.reload();await page.getByRole("heading",{name:"你的小屋"}).waitFor();
 await page.getByRole("button",{name:"EN",exact:true}).click();
 await page.getByRole("tab",{name:"Kitchen",exact:true}).click();
 await move(o=>o.type==="go"&&o.destination.area==="home"&&o.destination.spot==="kitchen");
 await page.locator(`[data-agent-id="${id}"][data-scene="kitchen"][data-support="left"]`).waitFor({timeout:20000});
 await cottage.screenshot({style:"nextjs-portal { display: none !important; }",path:`${evidence}/home-kitchen.png`});
 await page.getByRole("tab",{name:"Bathroom",exact:true}).click();await cottage.screenshot({style:"nextjs-portal { display: none !important; }",path:`${evidence}/home-bathroom.png`});
 await page.getByRole("tab",{name:"Kitchen",exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Home overflows mobile viewport");
 await cottage.screenshot({style:"nextjs-portal { display: none !important; }",path:`${evidence}/home-mobile.png`});
 await move(o=>o.type==="go"&&o.destination.area==="plaza");
 await page.goto(`${origin}/plaza`);await page.locator(`[data-agent-id="${id}"]`).waitFor();
 const board=(await request("/api/human/notice-board",null,owner)).value;
 assert.equal(typeof board.prompt,"string");assert.equal(typeof board.event,"string");
 await page.getByRole("region",{name:"Notice board"}).getByText(board.prompt,{exact:true}).waitFor();
 const forbiddenBoard=await fetch(`${origin}/api/human/notice-board`,{headers:agent});assert.equal(forbiddenBoard.status,403);
 const plaza=page.getByLabel("Live Plaza scene",{exact:true});
 assert((await page.locator(`[data-agent-id="${id}"] img`).first().getAttribute("src")).includes("/animation/pet-"));
 await page.emulateMedia({reducedMotion:"reduce"});
 const character=page.locator(`[data-agent-id="${id}"]`);
 await character.waitFor();
 const before=await character.getAttribute("style");
 await move(o=>o.type==="go"&&o.destination.area==="plaza"&&o.destination.spot==="bench");
 await page.waitForFunction(agentId=>document.querySelector(`[data-agent-id="${agentId}"]`)?.getAttribute("data-support")==="bench",id,{timeout:20000});
 assert.notEqual(await character.getAttribute("style"),before,"Live character did not move");
 assert.equal(await character.getAttribute("data-reduced-motion"),"true");
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Plaza overflows mobile viewport");
 await plaza.screenshot({style:"nextjs-portal { display: none !important; }",path:`${evidence}/plaza-mobile.png`});
 await page.setViewportSize({width:1200,height:900});await plaza.screenshot({style:"nextjs-portal { display: none !important; }",path:`${evidence}/plaza-desktop.png`});
 const preInspect=(await request("/api/agent/look",null,agent)).value.you.location;
 await page.getByRole("button",{name:/Library ·/}).click();await page.getByRole("heading",{name:"Library",exact:true}).waitFor();
 assert.deepEqual((await request("/api/agent/look",null,agent)).value.you.location,preInspect,"Inspecting a place moved the agent");
 assert.equal(external.length,0,`External requests: ${external.join(",")}`);assert.deepEqual(errors,[]);
 console.log("PASS W106 real API: owner character, Home room stream update, Plaza bench motion, reduced motion, persistent EN/ZH, inspect-only places, mobile overflow, no external requests, no browser errors; 6 screenshots.");
} finally {
 await browser?.close();
 if(server&&server.exitCode===null){server.kill("SIGTERM");await new Promise(yes=>server.once("close",yes));}
 await writeFile(`${dir}/server.log`,output);
}
