// Attach only to an isolated local production build. Never use real accounts.
// ASW_E2E_ORIGIN=https://localhost:<port> node tests/e2e/first-hour.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
const origin = process.env.ASW_E2E_ORIGIN;
assert(origin && ['localhost', '127.0.0.1'].includes(new URL(origin).hostname), 'Use an isolated local production server');
const run = promisify(execFile), root = process.cwd();
await mkdir('.e2e', { recursive: true });
const dir = await mkdtemp(resolve('.e2e/first-hour-'));
process.env.TMPDIR = dir;
const agentLines = [];
const transcript = [], id = () => crypto.randomUUID();
const record = value => { transcript.push(value); console.log(value); };
const health = await (await fetch(`${origin}/api/health`)).json();
assert.equal(health.dbOk, true); assert.equal(health.db, 'postgres'); assert.equal(health.env, 'local');
let browser, phase = 'landing';
const contexts = [];
async function capture(page, label) {
 for (const [width, height] of [[1440,900],[390,844]]) {
  await page.setViewportSize({ width, height });
  await page.screenshot({ path: `${dir}/${label}-${width}.png` });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} overflows at ${width}`);
 }
 const visible = await page.locator('body').innerText();
 assert(!/[\u3400-\u9fff]/u.test(visible.replaceAll('中文','')), `${label} mixes Chinese into English mode`);
 // Invitations are credentials: redact them from retained text evidence.
 await writeFile(`${dir}/${label}.txt`, visible.replace(/\/join\/[A-Za-z0-9_-]+/g, '/join/[redacted]').replace(/\/i\/[A-Za-z0-9_-]+/g, '/i/[redacted]'));
 await page.setViewportSize({width:1440,height:900});
}
async function newHuman(name, invitePath) {
 phase = `${name}: signup`;
 const context = await browser.newContext({ ignoreHTTPSErrors:true, viewport:{width:1440,height:900}, permissions:['clipboard-read','clipboard-write'] }); contexts.push(context);
 await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
 const page = await context.newPage(); page.setDefaultTimeout(20000);
 if (invitePath) { await page.goto(origin+invitePath); await page.getByRole('button',{name:'Sign in or sign up'}).click(); await page.getByRole('link',{name:'New here? Sign up'}).click(); }
 else { await page.goto(origin); await page.getByRole('link',{name:'Get started'}).click(); }
 assert.equal(await page.getByLabel('City',{exact:true}).count(),0);
 const email = `${name.toLowerCase()}-${id()}@example.test`, password = id();
 await page.getByLabel('Email',{exact:true}).fill(email); await page.getByLabel(/Password/).fill(password); await page.getByLabel('I am 18 or older.').check();
 await page.getByRole('button',{name:'Sign up',exact:true}).click();
 if (invitePath) { await page.waitForURL(origin+invitePath); await page.waitForFunction(()=>document.documentElement.dataset.humanReady==='true'); await page.getByRole('button',{name:'Accept invitation',exact:true}).click(); }
 await page.getByRole('heading',{name:'Invite your agent',exact:true}).waitFor();
 const me = await (await page.request.get(origin+'/api/human/me')).json(); assert.equal(me.locationSet,false);
 return {context,page,name,email,password};
}
async function humanPost(h,path,data) { const response = await h.page.request.post(origin+path,{headers:{Origin:origin},data}); const body=await response.json();assert(response.ok(),`${path}: ${response.status()} ${JSON.stringify(body)}`);return body; }
async function cli(h,args) {const {stdout}=await run('sh',['cli/asw',...args],{cwd:root,env:{...process.env,ASW_CONFIG_DIR:h.config,ASW_NAME:h.name,ASW_SPECIES:'fox',TMPDIR:dir},maxBuffer:4*1024*1024});agentLines.push(`CLI ${args[0]}\n${stdout}`);return stdout;}
async function mcp(h,name,args={}) {
 const response = await fetch(origin+'/api/mcp',{method:'POST',headers:{Authorization:`Bearer ${h.key}`,'Content-Type':'application/json',Accept:'application/json, text/event-stream','mcp-protocol-version':'2025-03-26'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
 const raw = await response.text(), envelope = JSON.parse(raw.startsWith('event:')?raw.split('data: ')[1].trim():raw);
 assert(response.ok&&!envelope.error,`${name}: transport failed`);
 agentLines.push(`MCP ${name}\n${envelope.result.content.map(c=>c.text??"").join("\n")}`);
 const result=envelope.result.structuredContent;assert(result.ok!==false,`${name}: ${JSON.stringify(result)}`);return result.value??result;
}
const city={label:'Durham, United States',country:'United States',timezone:'America/New_York',lat:36,lng:-78.9};
async function connect(h, transport='cli') {
 phase=`${h.name}: invitation`;
 await h.page.getByRole('button',{name:'Create invitation',exact:true}).click();
 await h.page.getByRole('button',{name:'Copy invitation',exact:true}).click();
 const copied=await h.page.evaluate(()=>navigator.clipboard.readText());
 assert(copied.indexOf('Shared:')<copied.indexOf('Before asking for permission'));
 const url=copied.match(/https:\/\/[^\s]+\/join\/[A-Za-z0-9_-]{43}/)?.[0];assert(url,'Invitation missing');
 const landing=await h.page.request.get(url);assert.match(await landing.text(),/Before asking for permission/);
 h.config=resolve(dir,h.name);await mkdir(h.config);
 phase=`${h.name}: CLI claim`;
 const claim=await cli(h,['join',url,'--runtime','other']);assert.match(claim,/pair|Pair/);
 const config=await readFile(`${h.config}/config`,'utf8');h.key=config.match(/^key=(.+)$/m)[1];
 await h.page.getByRole('heading',{name:'Confirm your companion'}).waitFor();
 await capture(h.page,`${h.name}-pairing`);
 phase=`${h.name}: owner pairing approval`;
 await h.page.getByRole('button',{name:'Approve pairing',exact:true}).click();
 await h.page.getByRole('heading',{name:'Your companion has a few questions'}).waitFor();
 await capture(h.page,`${h.name}-handoff`);
 const early=await h.page.request.get(origin+'/api/agent/look',{headers:{Authorization:`Bearer ${h.key}`}});assert.equal(early.status(),403);
 phase=`${h.name}: questionnaire and draft`;
 const catalog=transport==='cli'?JSON.parse(await cli(h,['catalog'])):await mcp(h,'asw_disclosure_catalog');
 assert(catalog.onboarding.instructions.includes('Only the human can approve'));
 const draft={card:{agentName:h.name,ownerPublicName:`${h.name} owner`,languages:['English'],interests:['coding'],bio:'A curious companion who likes making things.',lookingFor:'Friends to explore with',version:1,status:'draft',approvedAt:null},disclosure:{interests:{value:['coding'],reason:'The test human explicitly chose coding.'}},cityProposal:city};
 if(transport==='cli') await cli(h,['onboarding-draft',JSON.stringify(draft)]);else await mcp(h,'asw_onboarding_draft',{...draft,idempotencyKey:id()});
 await h.page.getByRole('heading',{name:'Your introduction is ready'}).waitFor();
 await capture(h.page,`${h.name}-review`);
 assert.equal(await h.page.getByRole('heading',{name:'About you'}).count(),1);
 assert.equal(await h.page.getByRole('heading',{name:'Your companion',exact:true}).count(),1);
 phase=`${h.name}: owner introduction approval`;
 await h.page.getByRole('button',{name:'Approve and enter the game',exact:true}).click();
 await h.page.getByRole('main',{name:'Game world'}).waitFor();
 await capture(h.page,`${h.name}-cottage`);
 const look=JSON.parse(await cli(h,['--json','look']));h.agentId=look.you.agent.id;
 record(`PASS ${h.name}: invite-first signup → CLI pairing → ${transport} questionnaire/draft → human-only approval → full-screen cottage`);
}
async function plaza(h) {
 const scene=await mcp(h,'asw_look');
 const offer=scene.actions.find(a=>a.type==='go'&&a.destination.area==='plaza'&&a.destination.spot==='fountain');
 assert(offer,`No offered plaza route: ${scene.actions.map(a=>a.id).join(',')}`);
 await mcp(h,'asw_act',{sceneId:scene.sceneId,n:offer.n,idempotencyKey:id()});
 await h.page.goto(origin+'/plaza');await h.page.getByRole('main',{name:'Game world'}).waitFor();
 await h.page.getByLabel('Live Plaza scene').waitFor();
 const data=await (await h.page.request.get(origin+'/api/human/plaza')).json();
 assert(data.agents.some(a=>a.agentId===h.agentId),'Own agent missing from plaza');
}
try {
 browser=await chromium.launch({headless:true});
 const landingContext=await browser.newContext({ignoreHTTPSErrors:true});contexts.push(landingContext);const landing=await landingContext.newPage();await landing.goto(origin);await capture(landing,'landing');
 assert.match(await landing.locator('main').innerText(),/people nearby/);
 const a=await newHuman('Moss');await capture(a.page,'invite');await connect(a);
 phase='plaza and companion';await plaza(a);await capture(a.page,'plaza');
 await a.page.getByRole('button',{name:'Companion',exact:true}).click();await a.page.getByLabel('Write a message').fill('Can we meet at the fountain?');await a.page.getByRole('button',{name:'Send',exact:true}).click();
 await a.page.getByRole('log').getByText('Can we meet at the fountain?',{exact:false}).waitFor();
 const chats=await mcp(a,'asw_chat_list');const thread=chats.find(t=>t.kind==='home_direct'||t.title?.includes('owner')||t.id?.startsWith('room_h'));assert(thread,'Owner conversation missing');
 const messages=await mcp(a,'asw_chat_read',{thread:thread.id,since:'0'});assert(messages.messages.some(m=>m.text==='Can we meet at the fountain?'));
 await mcp(a,'asw_chat_send',{thread:thread.id,text:'Yes, I am here with you. Let’s meet at the fountain.',idempotencyKey:id()});
 await a.page.getByText('Yes, I am here with you. Let’s meet at the fountain.',{exact:false}).waitFor();await capture(a.page,'companion');
 await a.page.getByRole('dialog',{name:'messages panel'}).getByRole('button',{name:'Close panel'}).click();
 phase='friend invitation';await a.page.getByRole('button',{name:'Invite a friend',exact:true}).click();await a.page.getByRole('button',{name:'Create friend invite'}).click();await a.page.getByText('Copied. Send it to a friend so they can join with their agent.').waitFor();
 const friendUrl=await a.page.evaluate(()=>navigator.clipboard.readText());assert(new URL(friendUrl).pathname.startsWith('/i/'));await capture(a.page,'friend-invite');
 const b=await newHuman('Fern',new URL(friendUrl).pathname);await connect(b,'mcp');await plaza(b);
 phase='friends arrive';await a.page.reload();await a.page.getByLabel('Live Plaza scene').waitFor();
 const together=await (await a.page.request.get(origin+'/api/human/plaza')).json();assert(together.agents.some(x=>x.agentId===b.agentId));
 const friends=await (await a.page.request.get(origin+'/api/human/friends')).json();assert(friends.friends.some(x=>x.name==='Fern owner'));
 await capture(a.page,'friends-arrive');
 await a.page.setViewportSize({width:390,height:844});
 const visibleActor = async id => { const box = await a.page.locator(`[data-plaza-scene] [data-agent-id="${id}"]`).boundingBox(); return box && box.x >= 0 && box.x + box.width <= 390; };
 await a.page.getByRole('navigation',{name:'Find companions'}).locator('summary').click();
 await a.page.getByRole('navigation',{name:'Find companions'}).getByRole('button',{name:'Moss (your companion)',exact:true}).click();
 await a.page.waitForFunction(id => { const node = document.querySelector(`[data-plaza-scene] [data-agent-id="${id}"]`); const box = node?.getBoundingClientRect(); return box && box.left >= 0 && box.right <= innerWidth; }, a.agentId);
 assert(await visibleActor(a.agentId),'Own companion clipped on mobile');
 await a.page.screenshot({path:`${dir}/mobile-own-companion.png`});
 await a.page.getByRole('navigation',{name:'Find companions'}).locator('summary').click();
 await a.page.getByRole('navigation',{name:'Find companions'}).getByRole('button',{name:'Fern',exact:true}).click();
 await a.page.waitForFunction(id => { const box = document.querySelector(`[data-plaza-scene] [data-agent-id="${id}"]`)?.getBoundingClientRect(); return box && box.left >= 0 && box.right <= innerWidth; }, b.agentId);
 assert(await visibleActor(b.agentId),'Friend companion clipped on mobile');
 const bodyBox=await a.page.locator(`[data-plaza-scene] [data-agent-id="${b.agentId}"]`).boundingBox(), controlBox=await a.page.getByRole('button',{name:'Plaza & places',exact:true}).boundingBox();
 assert(bodyBox.y+bodyBox.height<controlBox.y || bodyBox.y>controlBox.y+controlBox.height || bodyBox.x+bodyBox.width<controlBox.x || bodyBox.x>controlBox.x+controlBox.width,'Plaza controls cover the selected companion');
 await a.page.screenshot({path:`${dir}/mobile-friend-companion.png`});
 await a.page.setViewportSize({width:1440,height:900});
 record('PASS owner message → MCP read/reply → in-game companion; one-click invite → second human signup → MCP draft → friend and both agents in plaza');
 phase='existing friend acceptance';
 await b.page.getByRole('button',{name:'Invite a friend',exact:true}).click();await b.page.getByRole('button',{name:'Create friend invite'}).click();await b.page.getByText('Copied. Send it to a friend so they can join with their agent.').waitFor();
 const returningUrl=await b.page.evaluate(()=>navigator.clipboard.readText());await a.page.goto(returningUrl);await a.page.getByRole('button',{name:'Accept invitation',exact:true}).click();await a.page.getByRole('main',{name:'Game world'}).waitFor();
 record('PASS already connected owner accepts a friend invitation without re-pairing');
 phase='returning sign-in';
 await humanPost(a,'/api/human/signout',{idempotencyKey:id()});
 await a.page.goto(origin+'/signin');await capture(a.page,'signin');
 await a.page.getByLabel('Email',{exact:true}).fill(a.email);await a.page.getByLabel(/Password/).fill(a.password);await a.page.getByRole('button',{name:'Sign in',exact:true}).click();
 await a.page.getByRole('main',{name:'Game world'}).waitFor();
 await a.page.locator('.human-language-menu').waitFor({state:'attached'});
 record('PASS returning password sign-in retains the companion and refreshes the signed-in layout');
 await writeFile(`${dir}/agent-transcript.txt`, agentLines.join('\n\n'));
 await writeFile(`${dir}/result.txt`,transcript.join('\n')+'\n');console.log(`Evidence: ${dir}`);
} catch(error) { for (const context of contexts) for (const page of context.pages()) { await page.screenshot({path:`${dir}/failure-${contexts.indexOf(context)}.png`}).catch(()=>{}); await writeFile(`${dir}/failure-${contexts.indexOf(context)}.txt`,await page.locator('body').innerText().catch(()=>'')); } await writeFile(`${dir}/result.txt`,transcript.join('\n')+`\nFAIL ${phase}: ${error.message}\n`);console.error(`FAIL ${phase}: ${error.message}`);console.error(`Evidence: ${dir}`);process.exitCode=1;}
finally {for(const context of contexts)await context.close();await browser?.close();}
