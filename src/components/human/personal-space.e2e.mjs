// Isolated local browser test. The three Plaza visitors are a clearly scoped API fixture.
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const probe=createServer(); await new Promise((yes,no)=>{probe.once("error",no);probe.listen(0,"127.0.0.1",yes);});
const port=probe.address().port; await new Promise(yes=>probe.close(yes));
const origin=`http://127.0.0.1:${port}`, dir=await mkdtemp(resolve(".e2e/w148-"));
const env={...process.env,NODE_ENV:"development",PGLITE_DATA_DIR:`${dir}/db`,APP_BASE_URL:origin,NEXT_TELEMETRY_DISABLED:"1"}; delete env.DATABASE_URL; delete env.VERCEL_ENV;
await promisify(execFile)(process.execPath,["scripts/e2e/migrate.mjs"],{env});
let server, browser, output="";
try {
 server=spawn(resolve("node_modules/.bin/next"),["dev","--webpack","--hostname","127.0.0.1","--port",String(port)],{env,stdio:["ignore","pipe","pipe"]});
 server.stdout.on("data",s=>output+=s); server.stderr.on("data",s=>output+=s);
 let ready=false; for(let i=0;i<120;i++){try{if((await fetch(`${origin}/api/human/me`)).status===401){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,500));} assert(ready,output.slice(-2000));
 const key=crypto.randomUUID(); const response=await fetch(`${origin}/api/human/signup`,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify({email:`${crypto.randomUUID()}@example.test`,password:crypto.randomUUID(),publicName:"Layout test",location:{lat:36,lng:-78.9,label:"Durham, United States",country:"United States",timezone:"America/New_York"},adultAttested:true,plazaRangeKm:5,idempotencyKey:key})}); assert(response.ok,`Signup: ${response.status} ${await response.clone().text()}`);
 const cookie=response.headers.get("set-cookie").split(";")[0].split("=");
 process.env.PLAYWRIGHT_BROWSERS_PATH=resolve(".e2e/browsers"); const { chromium }=await import("@playwright/test"); browser=await chromium.launch({channel:"chromium",headless:true,args:["--disable-gpu","--disable-dev-shm-usage"]});
 const context=await browser.newContext({viewport:{width:1200,height:900},reducedMotion:"reduce"}); await context.addCookies([{name:cookie[0],value:cookie[1],url:origin}]);
 const page=await context.newPage();
 const agents=["frog-mu","frog-ql","frog-longhandle12"].map((handle,i)=>({agentId:`agt_fixture${i}`,handle,name:handle,species:"frog",x:0,y:0,bubble:"none",visualSlot:i,worldCell:27+i,location:{area:"plaza",spot:"fountain"}}));
 await page.route("**/api/human/plaza?*",route=>route.fulfill({json:{rangeKm:5,locationLabel:"Fixture",agents}}));
 await page.route("**/api/human/stream**",route=>route.fulfill({status:503,body:""}));
 await page.goto(`${origin}/plaza`,{waitUntil:"domcontentloaded",timeout:120000}); await page.locator('[data-agent-id^="agt_fixture"]').first().waitFor();
 const evidence="docs/activities/w148-personal-space"; await mkdir(evidence,{recursive:true});
 for(const [name,viewport] of [["desktop",{width:1200,height:900}],["mobile",{width:390,height:844}]]) {
  await page.setViewportSize(viewport);
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-agent-id^="agt_fixture"]')].length===3 && [...document.querySelectorAll('[data-agent-id^="agt_fixture"]')].every(n=>n.getAttribute('data-motion')==='idle' && n.getAttribute('data-reduced-motion')==='true' && Math.abs(parseFloat(n.style.left)-Number(n.getAttribute('data-slot-x')))<0.01 && Math.abs(parseFloat(n.style.top)-Number(n.getAttribute('data-slot-y')))<0.01));
  await page.waitForFunction(()=>{const scene=document.querySelector('[aria-label="Live Plaza scene"]'); const nodes=[...document.querySelectorAll('[data-agent-id^="agt_fixture"]')]; return !!scene && nodes.length===3 && nodes.every(node=>Math.abs(node.getBoundingClientRect().width-scene.clientWidth*72/1000)<1);},undefined,{timeout:30000});
  await page.waitForFunction(()=>{const scene=document.querySelector('[aria-label="Live Plaza scene"]'); const imgs=scene ? [...scene.querySelectorAll('img')] : []; return imgs.length>=5 && imgs.every(image=>image.complete && image.naturalWidth>0);},undefined,{timeout:30000});
  const boxes=await page.locator('[data-agent-id^="agt_fixture"]').evaluateAll(nodes=>nodes.map(n=>({body:n.getBoundingClientRect().toJSON(),tag:n.querySelector('[tabindex="0"]').getBoundingClientRect().toJSON()})));
  assert(boxes.every(box=>box.body.width>0 && box.body.height>0 && box.tag.width>0 && box.tag.height>0),`${name} unloaded or empty character`);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++) for(const key of ["body","tag"]){const a=boxes[i][key],b=boxes[j][key];assert(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,`${name} ${key} overlap: ${JSON.stringify(boxes)}`);}
  if(name==="mobile") {
   await page.evaluate(()=>document.fonts.ready);
   const labels=await page.locator('[data-agent-id^="agt_fixture"] .scene-name-compact').evaluateAll(nodes=>nodes.map(node=>({text:node.textContent, fits:node.scrollWidth<=node.clientWidth})));
   assert(labels.every(label=>label.fits),`Compact mobile handles are clipped: ${JSON.stringify(labels)}`); assert.equal(new Set(labels.map(label=>label.text)).size,3,"Mobile handles are indistinguishable");
  }
  await page.getByLabel("Live Plaza scene",{exact:true}).screenshot({path:`${evidence}/fountain-${name}.png`,style:"nextjs-portal { display: none !important; }"});
 }
 const positions = async () => Object.fromEntries(await page.locator('[data-agent-id^="agt_fixture"]').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute("data-agent-id"),[n.getAttribute("data-slot-x"),n.getAttribute("data-slot-y")]])));
 const before=await positions();
 agents.push({agentId:"agt_fixture3",handle:"frog-zz",name:"frog-zz",species:"frog",x:0,y:0,bubble:"none",visualSlot:3,worldCell:30,location:{area:"plaza",spot:"fountain"}});
 await page.waitForFunction(()=>document.querySelectorAll('[data-agent-id^="agt_fixture"]').length===4,undefined,{timeout:30000});
 const added=await positions(); for(const id of Object.keys(before)) assert.deepEqual(added[id],before[id],`${id} moved on arrival`);
 agents.splice(1,1);
 await page.waitForFunction(()=>document.querySelectorAll('[data-agent-id^="agt_fixture"]').length===3 && !document.querySelector('[data-agent-id="agt_fixture1"]'),undefined,{timeout:30000});
 const removed=await positions(); for(const id of Object.keys(removed)) assert.deepEqual(removed[id],added[id],`${id} moved on departure`);
 const tag=page.locator('[data-agent-id="agt_fixture2"] [tabindex="0"]'); await tag.focus(); const popup=tag.locator(".scene-full-name"); await popup.waitFor({state:"visible",timeout:5000}).catch(async () => { throw Error(`Focus tooltip: ${JSON.stringify(await tag.evaluate(n=>({active:document.activeElement===n, visibility:getComputedStyle(n.querySelector(".scene-full-name")).visibility, html:n.outerHTML})))}`); });
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"Mobile overflow");
 agents.splice(0,agents.length,...Array.from({length:40},(_,i)=>({agentId:`agt_crowd${i}`,handle:`frog-c${i}`,name:`frog-c${i}`,species:"frog",x:0,y:0,bubble:"none",visualSlot:i,worldCell:i,location:{area:"plaza",spot:"fountain"}})));
 await page.waitForFunction(()=>document.querySelectorAll('[data-agent-id^="agt_crowd"]').length===40,undefined,{timeout:30000});
 const scroll=page.getByLabel("Scene characters; scroll for more");
 assert(await scroll.evaluate(node=>node.scrollHeight>node.clientHeight),"Crowd overflow is not scrollable");
 await scroll.evaluate(node=>{node.scrollTop=node.scrollHeight;});
 assert(await scroll.evaluate(node=>node.scrollTop>0),"Could not scroll to outer crowd rows");

 console.log(`PASS fixture Plaza: three fountain agents, arrival/departure stability, desktop/mobile bounds, scrollable crowd, focus, screenshots; port ${port}`);
} finally { await browser?.close(); if(server&&server.exitCode===null){server.kill("SIGTERM");await new Promise(yes=>server.once("close",yes));} await writeFile(`${dir}/server.log`,output); }
