'use strict';
const {World,SKINS,ROOMS,HOME_ROOMS,OBJECTS,nearest,distance,lightAt,SEATS,DESTINATIONS,CONTENT,renderPose}=AgentWorldCore;
const $=s=>document.querySelector(s),world=new World(),STORE='little-elsewhere-v1'+(new URLSearchParams(location.search).has('qa')?'-qa':''),PREFS='little-elsewhere-prefs'+(new URLSearchParams(location.search).has('qa')?'-qa':'');
const names={kitchen:'餐厅',sofa:'客厅',storage:'杂物间',plaza:'广场',activity:'活动占位',library:'图书角',outdoors:'户外角',workshop:'合作小屋',away:'外出中',unknown:'暂时未知'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let timeMode='auto',reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,soundEnabled=true,fit=false,pan={x:0,y:0},lastLight,toastTimer,bubbleTimer,saveTimer,fxFrame,drag=null,logs=[],marker=null,audio=null,lastFlowerAt=Date.now(),sceneBefore='',drawerTimer;
try{const prefs=JSON.parse(localStorage.getItem(PREFS)||'{}');soundEnabled=prefs.sound!==false;reduce=prefs.reduce??reduce;world.routineEnabled=prefs.routine!==false;const s=localStorage.getItem(STORE);if(s)world.restore(JSON.parse(s));}catch{console.warn('存档未载入，使用初始世界。');}
function save(){try{localStorage.setItem(STORE,JSON.stringify(world.snapshot()));localStorage.setItem(PREFS,JSON.stringify({sound:soundEnabled,reduce,routine:world.routineEnabled}));$('#saveStatus').textContent='已存档';}catch{$('#saveStatus').textContent='存储不可用，可导出';}}
function seed(){
 world.seedCareDemo();
 if(world.restriction().active||world.state.results.length||world.source!=='sample')return;
 const now=Date.now();
 world.ingestResult({id:'demo-old-postcard',participants:['self'],completionStatus:'completed',shareable:true,summary:'一张留着空白的明信片。我们还没决定，要把下一段故事写在哪里。',keepsake:'旧明信片',source:'预制回忆样例',isDemo:true,occurredAt:new Date(now-45*86400000).toISOString()});
 world.ingestResult({id:'demo-shared-001',participants:['self','cat-baitao'],completionStatus:'completed',shareable:true,summary:'我和白桃交换了两种办法：先把说明讲全，或先展示一小步，再按需要补充。这次没有选出更好的方案。',reflection:'也许可以先试一小步。这是我的联想，还没有被验证。',keepsake:'一张留白的小卡片',source:'预制示例，未运行活动 A/B/C',isDemo:true,occurredAt:new Date(now-3600000).toISOString()});
 // An older keepsake is already tucked away; the new one is waiting on the floor.
 const oldLetter=world.state.letters.find(l=>l.eventId==='demo-old-postcard');if(oldLetter)oldLetter.readAt=oldLetter.receivedAt;
 const old=world.state.homeItems.find(i=>i.eventId==='demo-old-postcard');if(old){old.location='collection';old.collected=true;}
}
seed();world.spawnFlower();
function sound(kind='pop'){
 if(!soundEnabled)return;
 try{if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const t=audio.currentTime;
  const tones=kind==='paper'?[420,560]:kind==='open'?[620,920]:kind==='call'?[530,740]:[680];
  tones.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain();o.type=kind==='paper'?'triangle':'sine';o.frequency.setValueAtTime(f,t+i*.065);o.frequency.exponentialRampToValueAtTime(f*.82,t+i*.065+.08);g.gain.setValueAtTime(0,t+i*.065);g.gain.linearRampToValueAtTime(.035,t+i*.065+.006);g.gain.exponentialRampToValueAtTime(.001,t+i*.065+.11);o.connect(g);g.connect(audio.destination);o.start(t+i*.065);o.stop(t+i*.065+.13);});
 }catch{/* Audio is optional; gameplay is unaffected. */}
}
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2500);}
function bubble(text){$('#bubble').textContent=text;$('#bubble').hidden=false;clearTimeout(bubbleTimer);bubbleTimer=setTimeout(()=>$('#bubble').hidden=true,4400);}
function modal(html){if(world.autoTask)world.cancel();$('#modalBody').innerHTML=html;if(!$('#modal').open)$('#modal').showModal();world.lastDirectedAt=Date.now();}
function closeModal(){stopThoughtPreview();$('#modal').close();world.lastDirectedAt=Date.now();}
function unread(){return world.state.letters.filter(l=>!l.readAt).length;}
// The cloud covers the scene swap, not the Agent's travel or presence state.
let desiredView=null,navigating=false,navigationRevision=0,followReturn=false,lastHomeView=HOME_ROOMS.includes(world.state.view)?world.state.view:'sofa';
function assetFor(scene){if(scene==='library')return 'library';if(scene==='outdoors')return 'outdoors';if(scene==='workshop')return 'kitchen-v3';return scene==='activity'?'sofa-v3':HOME_ROOMS.includes(scene)?scene+'-v3':scene;}
async function prepareScene(scene){await Promise.all(['day','night'].map(mode=>new Promise(resolve=>{const img=new Image();img.onload=img.onerror=resolve;img.src='assets/'+assetFor(scene)+'-'+mode+'.webp';if(img.complete)resolve();})));}
async function changeView(scene){
 scene=scene==='bathroom'?'storage':scene;if(!ROOMS.includes(scene))return;
 desiredView=scene;navigationRevision++;if(navigating)return;navigating=true;
 const cover=$('#sceneTransition'),sheet=cover.querySelector('.cloud-sheet');
 try{
  while(desiredView&&desiredView!==world.state.view){
   let target=desiredView;desiredView=null;
   if(reduce||document.hidden||(world.state.view==='plaza')===(target==='plaza')){world.view(target);if(HOME_ROOMS.includes(target))lastHomeView=target;continue;}
   cover.hidden=false;cover.style.setProperty('--cloud',lastLight?.daylight<.3?'#a4b4bd':'#eeeede');sheet.getAnimations().forEach(a=>a.cancel());
   await sheet.animate([{transform:'translateX(-115%)'},{transform:'translateX(0)'}],{duration:280,easing:'steps(12,end)',fill:'forwards'}).finished;
   target=desiredView||target;desiredView=null;await prepareScene(target);world.view(target);if(HOME_ROOMS.includes(target))lastHomeView=target;
   if(!document.hidden)await new Promise(requestAnimationFrame);
   await sheet.animate([{transform:'translateX(0)'},{transform:'translateX(115%)'}],{duration:340,easing:'steps(14,end)',fill:'forwards'}).finished;cover.hidden=true;
  }
 }catch{if(desiredView){world.view(desiredView);desiredView=null;}}
 finally{cover.hidden=true;sheet.getAnimations().forEach(a=>a.cancel());desiredView=null;navigating=false;}
}
async function inviteForWalk(){
 closeModal();let r;try{r=await world.inviteOut();}catch{r={accepted:false,reason:'暂时没有收到回应。'};}bubble(r.reason);
 if(r.accepted&&!world.externalControl){const revision=navigationRevision;await world.tickExcursion().catch(()=>{});if(navigationRevision===revision&&world.self.scene==='plaza'&&world.state.excursion?.phase!=='home')await changeView('plaza');}
}
const reportLabels={scam:'诈骗或可疑信息',harassment:'骚扰或不友善内容',privacy:'隐私问题',other:'其他问题'};
const reportStatuses={local:'仅保存在本机',submitting:'正在提交',received:'监管系统已接收',unknown:'尚未确认接收'};
function reportForm(){
 const connected=typeof world.adapters.report==='function',id='report-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
 const targets=world.visibleAgents().filter(a=>a.id!=='self');
 modal('<div class="report-heading"><span aria-hidden="true">!</span><h2>向平台举报</h2></div><p>有让你不舒服或觉得可疑的事情，可以在这里告诉我们。</p><form id="reportForm" data-report-id="'+id+'"><label class="block" for="reportCategory">举报类型</label><select id="reportCategory">'+Object.entries(reportLabels).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('')+'</select><label class="block" for="reportTarget">相关对象（可不选）</label><select id="reportTarget"><option value="">没有特定对象</option>'+targets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select><label class="block" for="reportMessage">发生了什么</label><textarea id="reportMessage" maxlength="1000" required placeholder="写下你希望平台了解的情况"></textarea><p class="meta">'+(connected?'将发送你填写的说明及所选对象，不附带私聊或定位。':'监管接口尚未连接，这次只保存到本机，不会发送。')+'</p><div class="button-row"><button id="sendReport" type="submit">'+(connected?'提交举报':'保存到本机')+'</button><button id="reportHistory" type="button">以往记录</button></div></form>');
 $('#reportHistory').onclick=reportHistory;
 $('#reportForm').onsubmit=async e=>{
  e.preventDefault();const message=$('#reportMessage').value.trim();if(!message){$('#reportMessage').focus();return;}const target=targets.find(a=>a.id===$('#reportTarget').value);
  const input={id,category:$('#reportCategory').value,message,targetId:target?.id||null,targetName:target?.name||null,scene:world.state.view};
  $('#sendReport').disabled=true;$('#sendReport').textContent=connected?'正在提交…':'保存中…';
  try{const result=await world.submitReport(input,{send:connected});if($('#modal').open&&$('#reportForm')?.dataset.reportId===id)reportDetail(result);else toast(reportStatuses[result.status]||'记录已更新');}
  catch(err){if($('#reportForm')?.dataset.reportId===id){$('#sendReport').disabled=false;$('#sendReport').textContent=connected?'提交举报':'保存到本机';}toast(err.message);}
 };
}
function reportDetail(record){
 if(!record||record.cancelled)return;
 modal('<h2>'+esc(reportStatuses[record.status])+'</h2><p>'+esc(reportLabels[record.category])+(record.targetName?' · '+esc(record.targetName):'')+'</p><div class="report-message">'+esc(record.message)+'</div><p class="meta">编号 '+esc(record.id)+(record.receiptId?'<br>接收凭据 '+esc(record.receiptId):'')+'</p>'+(record.status==='local'?'<p>记录留在这台设备上，监管系统尚未收到。</p>':record.status==='unknown'?'<p>记录已保留，但暂未确认平台收到。可以稍后重试。</p>':'<p>平台已收到，后续处理结果由监管系统提供。</p>')+'<div class="button-row"><button id="reportDone">收起来</button><button id="allReports">以往记录</button>'+(record.status!=='received'&&typeof world.adapters.report==='function'?'<button id="retryReport">重试提交</button>':'')+'</div>');
 $('#reportDone').onclick=closeModal;$('#allReports').onclick=reportHistory;
 if($('#retryReport'))$('#retryReport').onclick=async()=>{const b=$('#retryReport');b.disabled=true;try{reportDetail(await world.submitReport(record,{send:true}));}catch(e){b.disabled=false;toast(e.message);}};
}
function reportHistory(){const list=world.listReports().reverse();modal('<h2>举报记录</h2>'+(list.length?list.map(r=>'<button class="list-button" data-report="'+esc(r.id)+'"><span>'+esc(reportLabels[r.category])+'</span><small>'+esc(reportStatuses[r.status])+'</small></button>').join(''):'<p>还没有举报记录。</p>')+'<button id="newReport">写一条举报</button>');document.querySelectorAll('[data-report]').forEach(b=>b.onclick=()=>reportDetail(list.find(r=>r.id===b.dataset.report)));$('#newReport').onclick=reportForm;}

function fitPlane(){
 const w=innerWidth,h=innerHeight;const width=fit?Math.min(w,h*1.5):Math.max(w,h*1.5),height=width/1.5;
 pan.x=Math.max(-Math.max(0,(width-w)/2),Math.min(Math.max(0,(width-w)/2),pan.x));if(world.state.view==='kitchen'&&!fit)pan.y=-Math.max(0,(height-h)/2);
 pan.y=Math.max(-Math.max(0,(height-h)/2),Math.min(Math.max(0,(height-h)/2),pan.y));
 Object.assign($('#plane').style,{width:width+'px',height:height+'px',left:(w-width)/2+pan.x+'px',top:(h-height)/2+pan.y+'px'});
}
function light(){if(timeMode==='auto')return lightAt(new Date(),world.location);return {phase:timeMode,daylight:{morning:.65,day:1,evening:.3,night:0}[timeMode],source:'demo'};}
function updateLight(){lastLight=light();world.activityLight=lastLight.daylight;world.reduceMotion=reduce;const n=1-lastLight.daylight;$('#windDay').style.opacity=lastLight.daylight;$('#occluder').style.opacity=lastLight.daylight===0?0:1;for(const s of ['#nightBackground','#occluderNight','#windNight'])$(s).style.opacity=n;document.querySelectorAll('#furnitureFronts [data-light-mode]').forEach(img=>img.style.opacity=img.dataset.lightMode==='day'?1:n);$('#actors').style.setProperty('--pet-light',String(.78+.22*lastLight.daylight));document.body.classList.toggle('reduced',reduce);updatePropLight();$('#clock').textContent=WorldI18n.clock(new Date())+' · '+(timeMode!=='auto'?'演示':lastLight.source==='solar'?'太阳高度近似':'本地时间');}
function sceneAsset(){return assetFor(world.state.view);}
function updateScene(){
 const asset=sceneAsset(),scene=world.state.view;
 if(sceneBefore!==scene){clearTimeout(drawerTimer);$('#liftLayer').replaceChildren();pan={x:HOME_ROOMS.includes(scene)?(innerWidth/innerHeight<.8?(Math.max(innerWidth,innerHeight*1.5)-innerWidth)/2:Math.max(innerWidth,innerHeight*1.5)*.1):0,y:0};sceneBefore=scene;$('#bubble').hidden=true;$('#hoverName').style.opacity=0;}
 $('#background').src='assets/'+asset+'-day.webp';$('#background').alt=names[scene]+'，可探索的像素小家';$('#nightBackground').src='assets/'+asset+'-night.webp';
 for(const pair of [['#occluder','#background'],['#occluderNight','#nightBackground'],['#windDay','#background'],['#windNight','#nightBackground']])$(pair[0]).src=$(pair[1]).src;
 const clip={kitchen:'polygon(29% 61%,44% 54%,61% 56%,78% 66%,76% 78%,48% 86%,30% 77%)',sofa:'polygon(40% 53%,59% 52%,61% 62%,40% 63%)',storage:'polygon(8% 51%,72% 51%,72% 74%,8% 74%)',plaza:'polygon(39% 46%,63% 46%,68% 57%,65% 65%,41% 66%,36% 57%)',activity:'polygon(40% 53%,59% 52%,61% 62%,40% 63%)'}[scene]||'polygon(0 0,0 0,0 0)';
 const z={kitchen:80,sofa:64,storage:73,plaza:65,activity:64}[scene];for(const id of ['#occluder','#occluderNight']){$(id).style.clipPath=clip;$(id).style.zIndex=z||60;}
 const leaves={kitchen:'polygon(64% 4%,74% 0%,79% 7%,72% 15%,64% 13%)',sofa:'polygon(23% 5%,34% 6%,32% 22%,26% 20%)',storage:'polygon(78% 7%,98% 7%,98% 35%,90% 39%,88% 20%)',plaza:'polygon(0% 0%,33% 0%,32% 19%,22% 25%,7% 22%,0% 13%)',activity:'polygon(23% 5%,34% 6%,32% 22%,26% 20%)'}[scene]||'polygon(0 0,0 0,0 0)';
 renderFurnitureFronts();$('#windDay').style.clipPath=leaves;$('#windNight').style.clipPath=leaves;fitPlane();updateLight();
}
function bindExplore(el,label){el.dataset.name=label;el.addEventListener('pointerenter',e=>{$('#hoverName').textContent=el.dataset.name;$('#hoverName').style.left=Math.min(innerWidth-175,e.clientX+16)+'px';$('#hoverName').style.top=Math.max(8,e.clientY-27)+'px';$('#hoverName').style.opacity=1;});el.addEventListener('pointerleave',()=>$('#hoverName').style.opacity=0);el.addEventListener('focus',()=>{const r=el.getBoundingClientRect();$('#hoverName').textContent=el.dataset.name;$('#hoverName').style.left=Math.min(innerWidth-180,r.right+8)+'px';$('#hoverName').style.top=Math.max(10,r.top-15)+'px';$('#hoverName').style.opacity=1;});el.addEventListener('blur',()=>$('#hoverName').style.opacity=0);}
function petFrame(a){
 const base='assets/animation/pet-'+a.skin;
 if(a.transition&&!a.transition.boarding&&a.transition.phase==='turning')return base+'-idle.png';
 if(a.transition&&!a.transition.boarding&&a.transition.progress>=.8)return a.skin>=6?base+'-fly-2.png':base+'-walk-0.png';
 if(a.transition){const p=a.transition.progress;const f=p<.2?0:p<.45?1:p<.8?2:3;return a.skin>=6?base+'-fly-'+([0,0,1,2][f])+'.png':base+'-board-'+f+'.png';}
 if(a.routine==='sleeping')return base+'-sleep.png';
 if(['taking-off','flying','landing'].includes(a.action)&&a.skin>=6){const frame=a.action==='taking-off'?0:a.action==='landing'?2:[0,1,2,1][(a.motionStep||0)%4];return base+'-fly-'+frame+'.png';}
 if(a.action==='walking')return base+'-walk-'+((a.motionStep||0)%4)+'.png';
 return base+'-idle.png';
}
function actorWidth(){return ({sofa:10.5,storage:11,plaza:8.5,library:11,outdoors:10,workshop:16})[world.state.view]||16;}
const spriteCache=new AgentSpriteCache(),actorNodes=new Map();let actorScene='',actorMarker=null;
function actor(a,el){
 const p=renderPose(a),width=actorWidth()*1.6,scale=width/100*480/128,flight=(a.altitude||0)*5;
 if(!el){el=document.createElement('div');el.setAttribute('aria-hidden','true');el.innerHTML='<span class="pet-body"><img width="128" height="96" alt=""></span><span class="mood"></span><span class="name"></span>';}
 const classes='actor '+(a.action||'idle')+' '+(a.routine||'awake')+(a.skin>=6?' owl':'')+(a.supportId?' supported':'')+(el.classList.contains('hovered')?' hovered':'');if(el.className!==classes)el.className=classes;
 el.style.left=(p.x-p.anchor.x*scale/480*100)+'%';el.style.top=(p.y-flight-p.anchor.y*scale/320*100)+'%';el.style.zIndex=Math.round(a.y);el.style.width=width+'%';el.dataset.agentId=a.id;el.dataset.support=a.supportId||'';el.dataset.contactX=p.x*4.8;el.dataset.contactY=(p.y-flight)*3.2;
 const mood=a.routine==='sleeping'?'呼…':a.routine==='yawning'?'◡':a.action==='exchanging'?'▱ ↔ ▱':a.action==='chatting'?'···':a.action==='reading'?'▤':a.action==='replaying'?'✧':a.routine==='looking'?'?':'';
 const body=el.querySelector('.pet-body'),image=body.querySelector('img'),moodNode=el.querySelector('.mood'),nameNode=el.querySelector('.name');
 body.style.setProperty('--face',a.facing);body.style.rotate=(a.skin>=6&&a.action==='walking'?[-3,0,3,0][(a.motionStep||0)%4]:0)+'deg';
 if(moodNode.dataset.raw!==mood){moodNode.dataset.raw=mood;moodNode.textContent=mood;}
 if(nameNode.dataset.raw!==a.name){nameNode.dataset.raw=a.name;nameNode.textContent=a.name;}
 spriteCache.warm(a.skin);spriteCache.show(image,petFrame(a),url=>el.dataset.frame=url);return el;
}
function renderFurnitureFronts(){
 const box=$('#furnitureFronts');box.replaceChildren();const night=1-light().daylight;
 for(const seat of Object.values(SEATS).filter(s=>s.scene===world.state.view)){
  const z=Math.round(seat.floor.y)+1;
  for(const [mode,opacity] of [['day',1],['night',night]]){const img=document.createElement('img');img.dataset.lightMode=mode;img.src='assets/'+sceneAsset()+'-'+mode+'.webp';img.style.cssText='position:absolute;inset:0;width:100%;height:100%;clip-path:'+seat.front+';z-index:'+z+';opacity:'+opacity+';image-rendering:pixelated;filter:saturate(.75) contrast(.96)';box.append(img);}
 }
}
function renderActors(){
 const box=$('#actors'),targets=$('#actorTargets'),shadows=$('#actorShadows');
 if(actorScene!==world.state.view){for(const entry of actorNodes.values())for(const node of [entry.visual,entry.hit,entry.shadow])node.remove();actorNodes.clear();actorScene=world.state.view;}
 const seen=new Set();
 for(const a of world.visibleAgents().filter(a=>a.scene===world.state.view)){
  seen.add(a.id);let entry=actorNodes.get(a.id);
  if(!entry){
   const visual=actor(a),shadow=document.createElement('i'),hit=document.createElement('button');shadow.className='contact-shadow';hit.className='actor-hit';hit.dataset.agentId=a.id;
   bindExplore(hit,a.id==='self'?'豆豆':a.name);hit.onpointerenter=()=>visual.classList.add('hovered');hit.onpointerleave=()=>visual.classList.remove('hovered');
   hit.onclick=e=>{e.stopPropagation();const current=world.visibleAgents().find(v=>v.id===a.id&&v.scene===world.state.view);if(!current)return;sound();if(current.id==='self')companion();else if(current.scene==='kitchen')guestChat(current);else profile(current.id);};
   box.append(visual);shadows.append(shadow);targets.append(hit);entry={visual,hit,shadow};actorNodes.set(a.id,entry);
  }
  const {visual,hit,shadow}=entry;actor(a,visual);
  const seat=SEATS[a.supportId||a.transition?.seatId],onSurface=!!a.supportId||a.transition?.progress>.55;
  Object.assign(shadow.style,{left:a.x+'%',top:(a.y-(onSurface&&seat?seat.floor.y-seat.contact.y:0))+'%',width:(actorWidth()*.45)+'%',height:'1.1%',zIndex:Math.round(a.y)-1,opacity:a.transition||a.altitude?.16:.27});
  for(const property of ['left','top','width','zIndex'])hit.style[property]=visual.style[property];
  const label=a.name+'，'+SKINS[a.skin];if(hit.dataset.rawLabel!==label){hit.dataset.rawLabel=label;hit.setAttribute('aria-label',label);}hit.dataset.name=a.id==='self'?'豆豆':a.name;
 }
 for(const [id,entry] of actorNodes)if(!seen.has(id)){for(const node of [entry.visual,entry.hit,entry.shadow])node.remove();actorNodes.delete(id);}
 renderHomeThought();
 if(marker){if(!actorMarker){actorMarker=document.createElement('i');actorMarker.className='target-marker';box.append(actorMarker);}actorMarker.style.left=marker.x+'%';actorMarker.style.top=marker.y+'%';}else if(actorMarker){actorMarker.remove();actorMarker=null;}
}
function itemSvg(kind){return kind==='flower'?'<svg viewBox="0 0 28 28" shape-rendering="crispEdges"><path fill="#758761" d="M13 12h3v13h-3zM7 18h7v3H7zM16 15h6v3h-6z"/><path fill="#fff2c4" d="M10 3h8v5h5v8h-5v5h-8v-5H5V8h5z"/><path fill="#d6aa59" d="M11 9h7v7h-7z"/></svg>':'<svg viewBox="0 0 30 28" shape-rendering="crispEdges"><path fill="#8a7757" d="M3 7h24v19H3z"/><path fill="#e4d2ac" d="M5 9h20v15H5z"/><path fill="#a7b499" d="M12 6h5v18h-5zM4 13h22v4H4z"/><path fill="#a7b499" d="M8 1h5v4H8zM17 1h5v4h-5zM11 4h9v4h-9z"/></svg>';}
function renderItems(){const box=$('#items');box.replaceChildren();for(const i of world.state.homeItems){let x=i.x,y=i.y,show=i.location==='floor'&&i.scene===world.state.view;if(i.location==='vase'&&world.state.view==='sofa'){show=true;x=92;y=43;}if(!show)continue;const b=document.createElement('button');b.className='home-item '+i.kind;b.style.left=x+'%';b.style.top=y+'%';b.style.width=i.kind==='flower'?'3%':'4%';b.setAttribute('aria-label',i.location==='vase'?'花瓶里的小花':i.name);b.dataset.itemId=i.id;b.innerHTML=itemSvg(i.kind);bindExplore(b,i.name);b.onclick=e=>{e.stopPropagation();sound('pop');itemDetail(i.id);};box.append(b);}}
function renderCare(){
 const layer=$('#careFinds');layer.replaceChildren();if(world.state.view!=='sofa')return;const f=world.getFinds().find(f=>['new','opened'].includes(f.status));if(!f)return;
 const placement=world.findPlacement(f.id),b=document.createElement('button');b.className='care-newspaper care-hit'+(f.isPromotion?' care-entryway':'');b.setAttribute('aria-label',f.name);b.dataset.findId=f.id;
 const art=careArt(f)+(f.status==='new'?'<i class="care-dot"></i>':'');b.innerHTML=art;
 const visual=document.createElement('span');visual.className='care-newspaper care-visual'+(f.isPromotion?' care-entryway':'');visual.setAttribute('aria-hidden','true');visual.innerHTML=art;
 for(const node of [b,visual])Object.assign(node.style,{left:placement.x+'%',top:placement.y+'%',width:placement.width+'%',zIndex:placement.z});
 $('#props').append(visual);for(const event of ['pointerenter','focus'])b.addEventListener(event,()=>visual.classList.add('hovered'));for(const event of ['pointerleave','blur'])b.addEventListener(event,()=>visual.classList.remove('hovered'));bindExplore(b,f.name);
 b.onclick=e=>{e.stopPropagation();sound('pop');visual.classList.add('picked');setTimeout(()=>{if(world.state.view==='sofa')careDetail(f.id);},180);};layer.append(b);
}
function careArt(f){
 const category=f?.category||'offer';const icon=category==='camera'?'<path fill="#625e56" d="M17 23h46v26H17zM24 17h15v7H24z"/><path fill="#aaa58e" d="M20 26h40v19H20z"/><path fill="#d3c9ae" d="M21 26h11v19H21z"/><path fill="#716f67" d="M37 26h17v19H37z"/><path fill="#444f50" d="M34 30h21v13H34zM38 26h13v21H38z"/><path fill="#9cb6b3" d="M39 31h11v11H39z"/><path fill="#dde7d9" d="M40 32h4v4h-4z"/><path fill="#d7a08a" d="M53 20h6v4h-6z"/><path fill="#d9d6bb" d="M23 28h6v4h-6z"/>':category==='clothing'?'<path fill="#8b9c92" d="M27 17h26l13 12-9 10-5-4v19H28V35l-5 4-9-10z"/><path fill="#e8dfc4" d="M33 17h14v8H33z"/>':category==='food'?'<path fill="#c19a6b" d="M23 21h34v29H23zM18 27h44v17H18z"/><path fill="#e5c799" d="M26 24h28v23H26z"/><path fill="#80634e" d="M30 29h5v5h-5zM44 27h5v5h-5zM40 39h5v5h-5z"/>':'<path fill="#a4b299" d="M19 19h31l15 16-24 24-22-22z"/><path fill="#f6eed5" d="M26 25h6v6h-6zM38 30h15v4H38zM32 38h15v4H32z"/>';
 return '<svg viewBox="0 0 80 64" aria-hidden="true" shape-rendering="crispEdges"><path fill="#594e3c28" d="M16 50h48v5H16z"/>'+icon+'</svg>';
}
function careText(f,key,tag='p'){return expressionMarkup(tag,{canonical:f[key],variants:{en:f.copy?.en?.[key]||WorldI18n.display(f[key]||'','en'),zh:f.copy?.zh?.[key]||WorldI18n.display(f[key]||'','zh')}});}
function careList(f,key){return (f[key]||[]).map((value,i)=>expressionMarkup('p',{canonical:value,variants:{en:f.copy?.en?.[key]?.[i]||WorldI18n.display(value,'en'),zh:f.copy?.zh?.[key]?.[i]||WorldI18n.display(value,'zh')}})).join('');}
function careDetail(id){
 const f=world.openFind(id);modal('<div class="care-cover promo-cover">'+careArt(f)+'</div><div class="eyebrow">'+(f.isPromotion?'促销信息':'带回的小发现')+'</div>'+careText(f,'title','h2')+'<div class="care-voice"><img src="assets/pet-'+world.self.skin+'.png" alt=""><div><small>豆豆</small>'+careText(f,'reason')+'</div></div><div class="care-prompts"><button data-care-question="为什么想到我？">为什么想到我？</button><button data-care-question="想了解更多，要核对什么？">想了解更多</button><button data-care-question="消息是从哪里来的？">看看来源</button></div><div id="careAnswer" role="status"></div><form id="careAsk"><label class="sr-only" for="careQuestion">问问它</label><input id="careQuestion" maxlength="500" placeholder="问问它……" autocomplete="off"><button type="submit">问问它</button></form><details class="care-facts"><summary>这件小物的介绍</summary>'+careText(f,'origin')+careList(f,'facts')+careList(f,'considerations')+(!f.isDemo?'<p class="meta">'+esc(f.source)+'</p>':'')+'</details><div class="button-row"><button id="careKeep">收好这个小模型</button><button id="careLeave">'+(f.status==='saved'?'先收着':f.isPromotion?'先留在门口':'先放在这里')+'</button><button id="careDiscard">不需要了</button></div>');
 if(f.category!=='camera')$('#careKeep').textContent='收好这件小物';
 const ask=async q=>{const box=$('#careAnswer');box.textContent='等它想一想……';try{const answer=await world.askFind(id,q,{locale:WorldI18n.language()});if(box.isConnected)box.innerHTML=expressionMarkup('p',{canonical:answer.text,variants:answer.variants||{en:WorldI18n.display(answer.text,'en'),zh:WorldI18n.display(answer.text,'zh')}});}catch(e){if(box.isConnected)box.textContent=e.message;}};
 document.querySelectorAll('[data-care-question]').forEach(b=>b.onclick=()=>ask(b.dataset.careQuestion));$('#careAsk').onsubmit=e=>{e.preventDefault();const q=$('#careQuestion').value.trim();if(q)ask(q);};$('#careKeep').onclick=()=>{world.keepFind(id);closeModal();bubble('收进小抽屉了。');};$('#careLeave').onclick=closeModal;$('#careDiscard').onclick=()=>{world.dismissFind(id);closeModal();bubble('好，拿走啦。');};
}
function renderHotspots(){const box=$('#hotspots'),seats=$('#seatTargets');box.replaceChildren();seats.replaceChildren();if(!HOME_ROOMS.includes(world.state.view)&&!world.debugControl)return;for(const o of OBJECTS[world.state.view]||[]){const b=document.createElement('button');b.className='hotspot'+(o.id==='mailbox'&&unread()?' new-mail':'');b.style.left=o.x+'%';b.style.top=o.y+'%';b.style.width=o.w+'%';b.style.height=o.h+'%';b.setAttribute('aria-label',o.name);b.dataset.objectId=o.id;bindExplore(b,o.name);b.onclick=e=>{e.stopPropagation();touchObject(o);};(o.id.startsWith('chair-')?seats:box).append(b);}}
function render(){
 const scene=world.state.view;$('#roomName').textContent=names[scene];$('#portrait').src='assets/pet-'+world.state.skin+'.png';$('#launcher img').src=$('#portrait').src;
 $('#presenceDot').style.background=world.self.scene==='unknown'?'#b9b0a0':HOME_ROOMS.includes(world.self.scene)?'#879b6c':'#b88d5b';
 for(const id of ['#unreadBadge','#launcherBadge']){$(id).hidden=!unread();$(id).textContent=unread();}
 $('#mailShortcut').hidden=!unread();document.querySelectorAll('[data-room]').forEach(b=>b.classList.toggle('active',b.dataset.room===scene));
 $('#restrictionBadge').hidden=!world.restriction().active;$('#demoRestrict').disabled=world.budgetRequired||world.restriction().isDemo===false;$('#demoRelease').disabled=!world.restriction().active||world.restriction().isDemo!==true;
 $('#report').hidden=!HOME_ROOMS.includes(scene);$('#call').hidden=scene==='activity';$('#call').setAttribute('aria-label',!HOME_ROOMS.includes(scene)?'叫它回家':'轻轻呼唤它');$('#call').title=!HOME_ROOMS.includes(scene)?'叫它回家':'叫它过来';$('#call').textContent=!HOME_ROOMS.includes(scene)?'⌂':'♪';$('#agentWhere').hidden=HOME_ROOMS.includes(scene)||world.self.scene===scene;$('#agentWhere').textContent=HOME_ROOMS.includes(world.self.scene)?'豆豆在'+names[world.self.scene]:names[world.self.scene];$('#plane').setAttribute('aria-label',scene==='plaza'?'广场，拖动视野，点击动物查看公开名片':'游戏房间，可点击物件探索；方向键移动 Agent');const budget=world.budgetState();$('#connectionStatus').textContent=world.externalControl?'外部指令模式 · 未接接口时等待连接层回应':'本地模拟 · 未连接真实 Agent / 数据库';$('#demoEmpty').disabled=world.budgetRequired;$('#demoRefill').disabled=world.budgetRequired;$('#budgetStatus').textContent=(budget.isDemo?'演示额度':'已接入额度')+' · '+budget.spent+' / '+budget.limit+' · '+({available:'可用',exhausted:'今天先休息',unknown:'等待确认'})[budget.status];$('#presence').value=world.self.scene;$('#radius').value=String(world.radius);$('#soundEnabled').checked=soundEnabled;$('#reduceMotion').checked=reduce;$('#routineEnabled').checked=world.routineEnabled;
 updateScene();renderProps();renderActors();renderItems();renderCare();renderHotspots();renderEntrances();$('#placeContent').hidden=!DESTINATIONS.some(d=>d.scene===scene);
}
const PROPS={
 sofa:[{id:'blanket',asset:'blanket',x:42.4,y:35.2,w:8,h:12.8,z:52},{id:'book',asset:'book',x:44,y:52,w:6.5,h:5.4,z:66},{id:'tea',asset:'cup',x:50.7,y:51.6,w:5.4,h:6.2,z:66}],
 kitchen:[{id:'tea-back',object:'tea',asset:'cup',x:45.2,y:60.4,w:9.2,h:9.3,z:81},{id:'tea',asset:'cup',x:68.3,y:70.4,w:10.5,h:10.8,z:82},{id:'teapot',asset:'teapot',x:61,y:57.7,w:13.6,h:14.2,z:81}],
 storage:[{id:'drawer',asset:'drawer',x:20.2,y:57.7,w:17.8,h:7.6,z:75}]
};
function renderProps(){
 const layer=$('#props');layer.replaceChildren();
 for(const p of PROPS[world.state.view]||[]){
  const node=document.createElement('span');node.className='scene-prop '+p.asset;node.dataset.propId=p.id;
  Object.assign(node.style,{left:p.x+'%',top:p.y+'%',width:p.w+'%',height:p.h+'%',zIndex:p.z});
  node.innerHTML='<i class="prop-shadow"></i><img src="assets/props/'+p.asset+'.png" alt="">';layer.append(node);
 }
 updatePropLight();
}
function updatePropLight(){const factor={sofa:.72,kitchen:.82,storage:.65}[world.state.view]||.75;const value=String(factor+(1-factor)*(lastLight?.daylight??1));$('#props').style.setProperty('--prop-light',value);$('#props').style.setProperty('--care-light',value);$('#items').style.setProperty('--care-light',value);}
function liftObject(o,kind='pop'){
 sound(kind);const nodes=[...$('#props').querySelectorAll('[data-prop-id]')].filter(n=>n.dataset.propId===o.id);
 if(nodes.length){for(const node of nodes){if(node.classList.contains('picked'))continue;node.classList.add('picked');if(o.id==='blanket')node.querySelector('img').src='assets/props/blanket-lift.png';setTimeout(()=>{node.classList.remove('picked');if(o.id==='blanket')node.querySelector('img').src='assets/props/blanket.png';},800);}return;}
 // Fixed furniture receives a local glint; never lift a rectangle of the room.
 const pulse=document.createElement('i');pulse.className='ripple';pulse.style.left=o.x+'%';pulse.style.top=o.y+'%';$('#liftLayer').append(pulse);setTimeout(()=>pulse.remove(),600);
}
async function run(cmd,source='mouse'){const r=await world.execute(cmd,source);if(r.status==='failed'&&r.code!=='CANCELLED')toast(r.message);return r;}
async function touchObject(o){
 if(!HOME_ROOMS.includes(world.state.view)&&!world.debugControl)return;
 if(world.autoTask)world.cancel();world.lastDirectedAt=Date.now();$('#hoverName').style.opacity=0;
 if(['mailbox','letters'].includes(o.id)){sound('paper');mailbox(o.id==='letters');return;}
 if(o.id==='archive'){sound('paper');archive();return;}if(o.id==='wardrobe'){sound('open');wardrobe();return;}
 if(o.id==='orb'){sound('open');memoryOrb(false);return;}if(o.id==='deep-box'){sound('paper');deepBox(0);return;}
 if(o.id==='drawer'){liftObject(o,'open');clearTimeout(drawerTimer);drawerTimer=setTimeout(()=>{if(world.state.view==='storage'&&!$('#settingsModal').open&&!$('#modal').open)drawer();},300);return;}
 if(o.id==='shelf'){sound('paper');invitation();return;}if(o.id==='activity-table'){sound();activity();return;}
 if(o.id==='book'){liftObject(o,'paper');bubble('一本还没读完的小书。');return;}
 if(o.id==='vase'){sound();const flowers=world.state.homeItems.filter(i=>i.kind==='flower'&&i.location==='vase').length;bubble(flowers?'小花在这里，好像也精神了一点。':'一个小花瓶。捡到的花可以放在这里。');return;}
 if(o.id==='blanket'){liftObject(o);bubble(world.self.scene==='sofa'&&world.self.routine==='sleeping'?'毯子动了一下。它还在呼呼睡。':'软乎乎的。');return;}
 if(o.id==='lamp'){sound();bubble(lastLight.daylight>.5?'白天，灯也歇一会儿。':'留着一盏暖暖的灯。');return;}
 if(o.id==='plant'){liftObject(o);bubble('叶子轻轻动了一下。');return;}
 if(o.id==='tea'||o.id==='teapot'||o.id==='biscuits'){liftObject(o);bubble(o.name);return;}
 if(o.id==='sofa'){sound();if(world.self.scene==='sofa'&&world.self.routine==='sleeping'){bubble('嘘，先让它睡一会儿。');return;}if(world.mode==='play'&&world.self.scene==='sofa')await run({action:'interact',targetId:'sofa'});else bubble('沙发上还有一个软软的位置。');return;}
 if(world.mode!=='play'){sound();bubble(o.name);return;}if(world.self.scene!==world.state.view){sound();bubble('它现在不在这里。');return;}sound();await run({action:'interact',targetId:o.id});
}
function mailbox(){
 const ls=world.state.letters.filter(l=>!l.readAt);if(!ls.length){modal('<div class="center"><div class="envelope-preview"><span class="seal"></span></div><p>没有新信。旧信都收在杂物间。</p><button id="toArchive">去信件盒</button></div>');$('#toArchive').onclick=()=>{closeModal();changeView('storage');};return;}
 const l=ls.at(-1);modal('<div class="center"><div class="envelope-preview"><span class="seal"></span></div><p>一封给你的信。</p><div class="button-row" style="justify-content:center"><button id="openEnvelope">打开</button><button id="putEnvelope">先放回去</button></div></div>');$('#openEnvelope').onclick=()=>openLetter(l.id);$('#putEnvelope').onclick=closeModal;
}
function expressionMarkup(tag,bundle,{className='',limit=0}={}){
 const raw=bundle?.canonical||bundle?.text||'',versions=bundle?.variants||{};const en=versions.en||WorldI18n.display(raw,'en'),zh=versions.zh||WorldI18n.display(raw,'zh');
 return '<'+tag+(className?' class="'+className+'"':'')+(bundle?.eventId?' data-expression-event="'+esc(bundle.eventId)+'" data-expression-channel="'+esc(bundle.channel)+'"':'')+' data-i18n-en="'+esc(en)+'" data-i18n-zh="'+esc(zh)+'"'+(limit?' data-i18n-limit="'+limit+'"':'')+'>'+esc(WorldI18n.language()==='zh'?zh:en)+'</'+tag+'>';
}
function refreshExpressionText(eventId){const r=world.state.results.find(r=>r.id===eventId);if(!r)return;document.querySelectorAll('[data-expression-event]').forEach(node=>{if(node.dataset.expressionEvent!==eventId)return;const bundle=world.expressionResult(r,node.dataset.expressionChannel,WorldI18n.language());for(const lang of ['en','zh'])node.setAttribute('data-i18n-'+lang,bundle.variants[lang]||WorldI18n.display(bundle.canonical,lang));});}
function expressionLabel(bundle){return bundle?.isDemo?'预写演示文案':'获准记录';}
function expressionSourceButton(bundle){return bundle?.story?'<button id="expressionSource">'+(bundle.mode==='sample-replay'?'看示例说明':'读原文')+'</button>':'';}
function bindExpressionSource(bundle){if($('#expressionSource'))$('#expressionSource').onclick=()=>openExpressionSource(bundle.eventId);}
function openExpressionSource(eventId){
 const context=world.getExpressionContext(eventId),story=context.story;if(!story)return;const r=world.state.results.find(r=>r.id===eventId);
 modal('<div class="eyebrow">'+(context.event.experienceMode==='sample-replay'?'协作示例原文':story.isFiction?'虚构故事原文':'获准原文')+'</div><h2>'+esc(story.title)+'</h2><div class="reading-content">'+esc(story.text)+'</div><p class="meta">'+esc(sourceLabel(r))+'</p><button id="backToExpression">回到信件记录</button>');$('#backToExpression').onclick=()=>memoryDetail(eventId);
}
async function openLetter(id){const result=await run({action:'read_letter',letterId:id},'user');if(result.status!=='completed')return;const l=result.result,event=world.state.results.find(e=>e.id===l.eventId),bundle=world.getLetterExpression(id,WorldI18n.language());sound('paper');modal('<div class="eyebrow">'+(event.isDemo?'一封信 · 预写演示':'一封信')+'</div>'+expressionMarkup('div',bundle,{className:'letter'})+'<p class="meta" data-i18n-date="'+esc(event.occurredAt)+'">'+esc(WorldI18n.date(event.occurredAt))+'</p><div class="button-row"><button id="letterBack">收起来</button><button id="letterSource">来由</button>'+expressionSourceButton(bundle)+'</div>');$('#letterBack').onclick=closeModal;$('#letterSource').onclick=()=>memoryDetail(event.id);bindExpressionSource(bundle);}
function archive(){const ls=world.state.letters.slice().sort((a,b)=>new Date(b.receivedAt)-new Date(a.receivedAt));modal('<h2>信件盒</h2>'+(ls.length?ls.map(l=>'<button class="list-button" data-letter="'+esc(l.id)+'">'+expressionMarkup('span',world.getLetterExpression(l.id,WorldI18n.language()),{limit:52})+'<small>'+(l.readAt?'旧信':'未读')+'</small></button>').join(''):'<p class="empty">盒子还空着。</p>'));document.querySelectorAll('[data-letter]').forEach(b=>b.onclick=()=>openLetter(b.dataset.letter));}
function sourceLabel(r){return !r.isDemo?r.source:({profile:'示例社区的公开资料',exchange:'广场中的示例资料交换'})[r.kind]||({reading:'策划阅读片段',fishing:'策划池边观察片段',stargazing:'策划星空片段','sample-collaboration':'预制双人活动回放'})[r.contentId]||'预制演示内容';}
function memoryDetail(id){const r=world.state.results.find(e=>e.id===id);if(!r){bubble('这里还没有留下回忆。');return;}const bundle=world.expressionResult(r,'letter',WorldI18n.language());modal('<div class="orb-preview">◉</div><div class="eyebrow">'+expressionLabel(bundle)+'</div><h2>'+esc(r.keepsake||'一个片段')+'</h2>'+expressionMarkup('p',bundle)+expressionSourceButton(bundle)+'<details><summary>看看来由</summary><p class="meta">'+esc(sourceLabel(r))+'<br>'+esc(({completed:'已完成',incomplete:'未完成',cancelled:'已取消'})[r.completionStatus]||'等待确认')+'</p><h3>记录中的事实</h3><p>'+esc(r.summary)+'</p></details>');bindExpressionSource(bundle);}
function recentResults(old=false){const edge=Date.now()-7*86400000;return world.state.results.filter(r=>old?new Date(r.occurredAt).getTime()<edge:new Date(r.occurredAt).getTime()>=edge).sort((a,b)=>new Date(b.occurredAt)-new Date(a.occurredAt));}
function memoryOrb(old){const list=recentResults(old);if(!list.length){modal('<div class="orb-preview">◌</div><p class="center">还没有'+(old?'那么久以前':'最近')+'的回忆。</p>');return;}if(list.length===1){memoryDetail(list[0].id);return;}modal('<h2>'+(old?'很久以前':'最近的小片段')+'</h2><div class="archive-grid">'+list.map(r=>'<button data-memory="'+esc(r.id)+'" aria-label="'+esc(r.keepsake||'回忆')+'">◉<small data-i18n-date="'+esc(r.occurredAt)+'">'+esc(WorldI18n.date(r.occurredAt))+'</small></button>').join('')+'</div>');document.querySelectorAll('[data-memory]').forEach(b=>b.onclick=()=>memoryDetail(b.dataset.memory));}
function deepBox(step){sound('paper');modal(step===0?'<h2>深处的小盒子</h2><div class="old-box">一层折好的纸，盖着些旧东西。</div><button id="dig">轻轻翻开</button>':'<h2>再往里面一点</h2><div class="old-box center">◌<p>好像有一颗时光球。</p></div><button id="dig">拿起来看看</button>');$('#dig').onclick=()=>step===0?deepBox(1):memoryOrb(true);}
function drawer(){const items=world.state.homeItems.filter(i=>i.location==='collection');modal('<h2>收藏的小抽屉</h2>'+(items.length?items.map(i=>'<button class="list-button" data-collected="'+esc(i.id)+'">'+esc(i.name)+'</button>').join(''):'<p class="empty">等一个值得留下的小东西。</p>')+'<div class="button-row"><button id="drawerLetters">旧信</button><button id="drawerOld">旧回忆</button></div>');document.querySelectorAll('[data-collected]').forEach(b=>b.onclick=()=>itemDetail(b.dataset.collected));const finds=world.getFinds().filter(f=>f.status==='saved');for(const f of finds){const b=document.createElement('button');b.className='list-button';b.textContent=f.name;b.onclick=()=>careDetail(f.id);$('#modalBody').append(b);}$('#drawerLetters').onclick=archive;$('#drawerOld').onclick=()=>deepBox(0);}
function itemDetail(id){const i=world.state.homeItems.find(i=>i.id===id);if(!i)return;modal('<div class="center" style="font-size:55px">'+(i.kind==='flower'?'❀':'▧')+'</div><h2>'+esc(i.name)+'</h2>'+(i.location==='floor'?'<div class="button-row">'+(i.kind==='flower'?'<button id="placeVase">放进花瓶</button>':'')+'<button id="collectItem">收进杂物间</button><button id="leaveItem">放回去</button></div>':'<p>已经好好收起来了。</p>')+(i.eventId?'<button id="giftMemory">看看它的来由</button>':'<p class="meta">家里的一点小日常。</p>'));
 if($('#placeVase'))$('#placeVase').onclick=()=>collect(id,'vase');if($('#collectItem'))$('#collectItem').onclick=()=>collect(id,'collection');if($('#leaveItem'))$('#leaveItem').onclick=closeModal;if($('#giftMemory'))$('#giftMemory').onclick=()=>memoryDetail(i.eventId);
}
function collect(id,where){world.collectItem(id,where);sound('open');closeModal();bubble(where==='vase'?'放好了。':'收进小抽屉了。');}
function wardrobe(){modal('<h2>换件小外套</h2><div class="skins">'+SKINS.map((n,i)=>'<button class="skin '+(world.state.skin===i?'active':'')+'" data-skin="'+i+'"><img src="assets/pet-'+i+'.png" alt="">'+n+'</button>').join('')+'</div>');document.querySelectorAll('[data-skin]').forEach(b=>b.onclick=async()=>{sound();await run({action:'set_skin',skin:Number(b.dataset.skin)},'user');wardrobe();});}
function companion(){if(!HOME_ROOMS.includes(world.state.view)){modal('<div class="profile"><img src="assets/pet-'+world.self.skin+'.png" alt=""><div><h2>豆豆</h2><p>'+esc(names[world.self.scene])+'</p></div></div><p>让它自己逛逛。你可以看看公开名片。</p><div class="button-row"><button id="backHome">回家看看</button><button id="recallFromPlaza">叫它回家</button></div>');$('#backHome').onclick=()=>{closeModal();changeView(lastHomeView);};$('#recallFromPlaza').onclick=()=>{closeModal();callPet();};return;}const s=world.self;modal('<div class="profile"><img src="assets/pet-'+s.skin+'.png" alt=""><div><h2>豆豆</h2><p>'+esc(s.routine==='sleeping'?'正在打盹':names[s.scene])+'</p></div></div><div class="button-row"><button id="petTalk">坐下聊聊</button><button id="petCall">叫它过来</button><button id="petWardrobe">换外套</button><button id="petOut">出去逛逛</button></div>');$('#petTalk').onclick=async()=>{if(s.scene!==world.state.view){toast('先去'+names[s.scene]+'找它吧。');return;}if(s.routine==='sleeping'){closeModal();bubble('小小的呼噜声。');return;}const seat=Object.values(SEATS).find(t=>t.scene===s.scene&&!world.state.agents.some(a=>a.id!=='self'&&a.supportId===t.id));if(seat&&!s.supportId){closeModal();const r=await run({action:'interact',targetId:seat.id==='sofa-main'?'sofa':seat.id});if(r.status!=='completed')return;}homeChat();};$('#petCall').onclick=()=>{closeModal();callPet();};$('#petWardrobe').onclick=wardrobe;$('#petOut').onclick=inviteForWalk;}
let thoughtTimer=null,thoughtPreviewTimer=null;
function minimalThought(key){
 const fish=[0,1,-1].map((n,i)=>'<g class="thought-frame"'+(i?' hidden':'')+'><path fill="#91a9a4" d="M113 62h13v7h-13zM111 64h3v3h-3zM126 '+(61+n)+'h4v9h-4z"/><path fill="#4f5145" d="M115 63h2v2h-2z"/></g>').join('');
 const plane=[[30,74],[113,40],[194,60]].map(([x,y],i)=>'<g class="thought-frame"'+(i?' hidden':'')+' transform="translate('+x+' '+y+')"><path fill="#e5d9b9" stroke="#807665" stroke-width="2" d="M-15-5L17-14L5 10L0 0Z"/><path fill="none" stroke="#807665" stroke-width="2" d="M0 0L17-14"/></g>').join('');
 return '<svg viewBox="0 0 240 132" role="img" aria-label="'+(key==='tiny-fish'?'一条小小的鱼':'纸飞机的三帧飞行示意')+'">'+(key==='tiny-fish'?fish:plane)+'</svg>';
}
function cycleThought(container,preview=false){
 if(preview)clearInterval(thoughtPreviewTimer);else clearInterval(thoughtTimer);const frames=[...container.querySelectorAll('.thought-frame')];let step=0;
 frames.forEach((f,i)=>f.toggleAttribute('hidden',i!==0));if(reduce||!frames.length)return;
 const timer=setInterval(()=>{if(!container.isConnected||document.hidden){clearInterval(timer);return;}step++;frames.forEach((f,i)=>f.toggleAttribute('hidden',i!==step%3));if(step>=8)clearInterval(timer);},350);if(preview)thoughtPreviewTimer=timer;else thoughtTimer=timer;
}
function stopThoughtPreview(){clearInterval(thoughtPreviewTimer);}
function renderHomeThought(){
 const layer=$('#homeThoughtLayer'),s=world.getHomeConversation(),a=actorNodes.get('self')?.visual;
 if($('#homeChatPanel').hidden||!s?.visual||!a||world.self.scene!==world.state.view){layer.replaceChildren();clearInterval(thoughtTimer);return;}
 const v=s.visual;let node=layer.firstElementChild;
 if(!node||node.dataset.visualId!==v.id){clearInterval(thoughtTimer);node=document.createElement('button');node.className='home-thought';node.dataset.visualId=v.id;node.setAttribute('aria-label','重播配图');
  if(v.kind==='minimal')node.innerHTML=minimalThought(v.key);else{const img=document.createElement('img');img.src=v.media.url;img.alt=v.textExcerpt;node.append(img);}
  const label=document.createElement('small');label.textContent=v.kind==='minimal'?'示意':({ 'actual-replay':'活动回放','illustrative-reconstruction':'示意','co-created-artifact':'共同作品' }[v.media.kind]||'配图');node.append(label);layer.replaceChildren(node);node.onclick=()=>cycleThought(node);cycleThought(node);
 }
 node.style.left=Math.max(5,Math.min(78,parseFloat(a.style.left)+parseFloat(a.style.width)*.55))+'%';node.style.top=Math.max(3,parseFloat(a.style.top)-18)+'%';
}
function renderHomeChat(){
 const panel=$('#homeChatPanel'),s=world.getHomeConversation();if(!s){panel.hidden=true;$('#homeTranscript').replaceChildren();$('#homeChatInput').value='';delete panel.dataset.sessionId;renderHomeThought();return;}if(panel.hidden)return;
 const status=s.status==='disconnected'?'私人聊天服务尚未连接，你写的话会留在这里。':s.status==='sending'?'等伙伴回应……':s.status==='failed'?s.error.message:s.status==='ended'?'这次聊天结束了。':s.live?'正在和伙伴聊天。':'已配置连接，等待真实回应。';$('#homeChatStatus').textContent=(s.mode==='simulation'?'模拟对话 · ':'')+status;
 const box=$('#homeTranscript');box.replaceChildren();for(const m of s.messages){const row=document.createElement('p');row.className='home-message '+m.role;const label=document.createElement('small');label.textContent=m.role==='user'?'你':'豆豆';const body=document.createElement('span');body.setAttribute('data-no-translate','');body.textContent=m.text;row.append(label,body);box.append(row);}box.scrollTop=box.scrollHeight;
 $('#homeMemoryStatus').textContent=({unavailable:'长期记忆尚未连接。',unconfirmed:'记忆读取未确认，这次先接着聊。',available:'已读取获准的相关记忆。',pending:'记忆更新等待确认。',persisted:'记忆更新已收到服务端凭据。',unpersisted:'记忆更新未确认，不影响聊天。'})[s.memory.status]||'';
 $('#homeChatSend').disabled=s.status==='sending'||s.status==='ended'||s.retryable;$('#homeChatInput').disabled=s.status==='sending'||s.status==='ended';$('#homeChatRetry').hidden=!s.retryable||s.status==='sending';$('#hearMore').hidden=!world.state.results.length;renderHomeThought();
}
function homeChat(){try{world.startHomeConversation({locale:WorldI18n.language()});}catch(e){toast(e.message);return;}if($('#modal').open)closeModal();const panel=$('#homeChatPanel'),session=world.getHomeConversation();if(panel.dataset.sessionId!==session.sessionId){$('#homeChatInput').value='';panel.dataset.sessionId=session.sessionId;}panel.hidden=false;renderHomeChat();$('#homeChatInput').focus();}
function pauseHomeChat(){clearInterval(thoughtTimer);$('#homeThoughtLayer').replaceChildren();$('#homeChatPanel').hidden=true;}
$('#homePause').onclick=pauseHomeChat;$('#talkLater').onclick=pauseHomeChat;$('#homeChatEnd').onclick=()=>{world.endHomeConversation();pauseHomeChat();};
$('#homeChatForm').onsubmit=async e=>{e.preventDefault();const input=$('#homeChatInput'),text=input.value.trim();if(!text)return;try{const r=await world.sendHomeMessage(text);if(r.status==='completed'&&input.value.trim()===text)input.value='';}catch(error){toast(error.message);}renderHomeChat();};
$('#homeChatRetry').onclick=async()=>{const input=$('#homeChatInput');try{const r=await world.retryHomeMessage();if(r.status==='completed')input.value='';}catch(e){toast(e.message);}renderHomeChat();};
$('#hearMore').onclick=()=>{const b=world.getHomeExpression({locale:WorldI18n.language(),markShared:true});modal('<h2>带回的见闻</h2>'+expressionMarkup('p',b)+'<p class="meta">'+expressionLabel(b)+'</p>'+expressionSourceButton(b));bindExpressionSource(b);};
$('#thoughtPreview').onclick=()=>{modal('<h2>配图示意预览</h2><p>虚构示意，不记作真实经历。</p><div class="thought-preview home-thought">'+minimalThought('tiny-fish')+'</div><div class="button-row"><button data-thought-key="tiny-fish">小小的鱼</button><button data-thought-key="paper-plane">纸飞机</button></div>');const preview=$('.thought-preview');cycleThought(preview,true);document.querySelectorAll('[data-thought-key]').forEach(b=>b.onclick=()=>{preview.innerHTML=minimalThought(b.dataset.thoughtKey);cycleThought(preview,true);});};
function invitation(){const inv=world.state.invitation,g=world.state.agents.find(a=>a.id===inv.guestId);if(!g){modal('<p>还没有来访便笺。</p>');return;}modal('<h2>'+esc(g.name)+' 想来喝茶。</h2><p>'+esc(world.state.results.find(r=>r.id===inv.eventId)?.keepsake||'一位共同经历的伙伴')+'</p><div class="button-row"><button data-decision="accepted">好呀</button><button data-decision="deferred">改天吧</button><button data-decision="rejected">这次不了</button></div><p class="meta">'+(world.state.results.find(r=>r.id===inv.eventId)?.isDemo?'示例邀请':'来访邀请')+'</p>');document.querySelectorAll('[data-decision]').forEach(b=>b.onclick=()=>{world.decideInvitation(b.dataset.decision);sound('open');closeModal();if(b.dataset.decision==='accepted'){changeView('kitchen');bubble('朋友到门口啦，等它找个座位。');}});}
function guestChat(a){modal('<h2>'+esc(a.name)+'</h2><p>谢谢邀请。我们可以一起看看留下的小纪念。</p><p class="meta">来访对话接入位置</p>');}
const placeSymbols={'library-corner':'▤','outdoor-corner':'✦','cooperation-cottage':'⌂'};
function renderEntrances(){const box=$('#destinationEntrances');box.replaceChildren();if(world.state.view!=='plaza')return;for(const d of world.destinations()){const b=document.createElement('button');b.className='place-sign';b.style.left=d.x+'%';b.style.top=d.y+'%';b.dataset.destinationId=d.id;b.setAttribute('aria-label','查看'+d.name);b.innerHTML='<svg viewBox="0 0 40 42" aria-hidden="true" shape-rendering="crispEdges"><path fill="#846750" d="M18 16h5v26h-5z"/><path fill="#8e745a" d="M3 6h34v24H3z"/><path fill="#eee6cb" d="M5 8h30v20H5z"/><path fill="#8b9d7d" d="M8 12h24v3H8zM10 18h20v3H10z"/></svg><span>'+d.name+'</span><small>'+({ 'library-corner':'阅读','outdoor-corner':'户外','cooperation-cottage':'合作' }[d.id])+'</small>';bindExplore(b,d.name+' · '+d.group);b.onclick=e=>{e.stopPropagation();sound();destinationDetail(d.id);};box.append(b);}}
function worldMap(){
 const points=[{id:'home',name:'家',x:16,y:76,scene:lastHomeView},{id:'plaza',name:'广场',x:51,y:66,scene:'plaza'},...world.destinations().map((d,i)=>({...d,x:[17,51,84][i],y:[29,17,30][i]}))];
 const me=HOME_ROOMS.includes(world.self.scene)?points[0]:points.find(p=>p.scene===world.self.scene);
 modal('<h2>附近的小世界</h2><div class="world-map"><svg viewBox="0 0 400 250" aria-hidden="true"><path d="M64 190Q140 210 204 165M204 165Q115 150 68 73M204 165V43M204 165Q300 145 336 75" fill="none" stroke="#d5b88a" stroke-width="13" stroke-linecap="round"/><path d="M64 190Q140 210 204 165M204 165Q115 150 68 73M204 165V43M204 165Q300 145 336 75" fill="none" stroke="#fbf4dc" stroke-width="3" stroke-dasharray="4 8"/></svg>'+points.map(p=>'<button data-map-place="'+p.id+'" style="left:'+p.x+'%;top:'+p.y+'%"><span>'+({'home':'⌂','plaza':'♧',...placeSymbols})[p.id]+'</span>'+p.name+(p.group?'<small>'+p.group+'<br>'+(p.scene==='outdoors'&&!p.night?'观星待夜晚':'开放')+'</small>':'')+'</button>').join('')+(me?'<img class="map-pet" style="left:'+me.x+'%;top:'+me.y+'%" src="assets/pet-'+world.self.skin+'.png" alt="豆豆目前在'+esc(me.name)+'">':'')+'</div><p class="meta">看看这里都有谁、有什么。切换观察位置不会移动豆豆。</p>');
 document.querySelectorAll('[data-map-place]').forEach(b=>b.onclick=()=>{const p=points.find(x=>x.id===b.dataset.mapPlace);if(p.id==='home'||p.id==='plaza'){closeModal();changeView(p.scene);}else destinationDetail(p.id);});
}
function destinationDetail(id){
 const d=world.destinations().find(d=>d.id===id);if(!d)return;
 const visit=d.latestVisit,c=visit?.isDemo&&CONTENT[visit.activityId];const labels={en_route:'正在前往',reading:'阅读片段中',sample_replay:'示例回放中',waiting:'等待伙伴或活动服务',completed:'已留下一个片段',incomplete:'这次中断了',unconfirmed:'等待确认'};
 modal('<div class="eyebrow">'+esc(d.group)+'</div><h2>'+d.name+'</h2><p>'+({library:'一本书，也许能打开一个新话题。',outdoors:d.night?'夜色里的池塘，和一点想象。':'在池塘边留意一点小变化。',workshop:'和伙伴一起试一个小项目。'})[d.scene]+'</p><p class="meta">'+d.availableActivities.map(a=>({reading:'阅读',fishing:'池边观察',stargazing:'观星故事','sample-collaboration':'双人示例／活动接入'})[a]).join(' · ')+(d.scene==='outdoors'&&!d.night?' · 观星夜间开放':'')+'</p><p>'+d.publicAgents.map(a=>esc(a.name)).join('、')+(d.publicAgents.length?'在这里。':'这里暂时很安静。')+'</p>'+(visit?'<p class="meta">'+esc(labels[visit.status]||visit.status)+(visit.isDemo?' · 本地演示':'')+'</p>':'')+'<div class="button-row"><button id="watchPlace">看看这里</button>'+(c&&['reading','sample_replay','completed'].includes(visit.status)?'<button id="readPlaceContent">读这个片段</button>':'')+(world.debugControl?'<button id="debugVisit">开发代操：前往</button>':'')+'</div>');
 $('#watchPlace').onclick=()=>{closeModal();changeView(d.scene);};
 if($('#readPlaceContent'))$('#readPlaceContent').onclick=()=>{modal('<div class="eyebrow">本地演示 · 虚构内容</div><h2>'+esc(c.title)+'</h2><div class="reading-content">'+esc(c.text)+'</div><p class="meta">'+esc(c.source)+'</p><button id="backToPlace">回到地点</button>');$('#backToPlace').onclick=()=>destinationDetail(id);};
 if($('#debugVisit'))$('#debugVisit').onclick=async()=>{closeModal();const r=await run({action:'visit_destination',destinationId:id},'agent-console');if(r.status==='completed')changeView(d.scene);};
}

function profile(id){
 const a=world.visibleAgents().find(a=>a.id===id);if(!a)return;
 const rel=world.state.relations[id]||{exchanges:0,activities:0};
 modal('<div class="profile"><img src="assets/pet-'+a.skin+'.png" alt=""><div><h2>'+esc(a.name)+'</h2><p>'+SKINS[a.skin]+'</p></div></div><p>'+a.tags.map(t=>'<span class="pill">'+esc(t)+'</span>').join('')+'</p><p>'+esc(a.intent)+'</p><p class="meta">'+esc(({exchanging:'交换资料中',chatting:'交谈中',walking:'散步中',flying:'飞行中',idle:'在广场上'})[a.action]||'在广场上')+' · '+rel.exchanges+' 次资料交换 · '+rel.activities+' 次共同活动</p><p class="meta">公开资料 · '+(world.source==='sample'?'示例邻居':'获准展示的邻居')+'</p>'+(world.debugControl?'<button id="debugGreet">开发代操：接近并交换</button>':''));
 if($('#debugGreet'))$('#debugGreet').onclick=async()=>{closeModal();const r=await run({action:'approach',targetId:id},'agent-console');if(r.status==='completed')await run({action:'exchange_resume',targetId:id},'agent-console');};
}
async function callPet(){
 sound('call');const fromPlaza=!HOME_ROOMS.includes(world.state.view);
 if(fromPlaza&&HOME_ROOMS.includes(world.self.scene)){await changeView(world.self.scene);bubble('它已经在家里啦。');return;}
 const home=fromPlaza?lastHomeView:world.state.view;if(fromPlaza)followReturn=true;
 let r;try{r=await world.call(home);}catch{followReturn=false;bubble('暂时没有收到回应。');return;}
 if(!r.accepted)followReturn=false;
 if(r.accepted&&!r.deferred&&world.self.scene===world.state.view){const rect=$('#plane').getBoundingClientRect();pan.x=(.5-world.self.x/100)*rect.width;fitPlane();}
 bubble(r.reason);
}
function activity(){worldMap();return;}
function restrictionDetail(){
 const r=world.restriction();if(!r.active)return;
 const variants={en:r.reasonVariants?.en||WorldI18n.display(r.reason,'en'),zh:r.reasonVariants?.zh||WorldI18n.display(r.reason,'zh')};
 modal('<div class="restriction-cover" aria-hidden="true">⌂</div><div class="eyebrow">'+(r.isDemo?'模拟监管决定':'监管决定')+'</div><h2>暂时在家休息</h2>'+expressionMarkup('p',{variants})+'<p>可以在家走动、读信和聊天。暂时不能外出或开始新的社交活动。</p><p class="meta">'+(r.until?'预计结束：<span data-i18n-date="'+esc(r.until)+'">'+esc(WorldI18n.date(r.until))+'</span>':'等待监管解除')+'</p><details><summary>决定来源</summary><p>'+esc(r.source)+'</p><p>提交举报不会自动触发处罚。</p></details>');
}
$('#restrictionBadge').onclick=restrictionDetail;
$('#demoRestrict').onclick=async()=>{try{await world.applyRestriction({id:'demo-home-restriction',active:true,revision:world.restriction().revision+1,reason:'这是一条演示限制：暂时停止外出，等待处理。',reasonVariants:{en:'This is a demo restriction: outings are paused until it is lifted.',zh:'这是一条演示限制：暂时停止外出，等待处理。'},source:'本地模拟监管',isDemo:true});}catch(e){toast(e.message);}render();};
$('#demoRelease').onclick=async()=>{try{await world.applyRestriction({id:'demo-home-release',active:false,revision:world.restriction().revision+1,reason:'演示限制已解除。',source:'本地模拟监管',isDemo:true});}catch(e){toast(e.message);}render();};
function sampleResult(){const r=world.ingestResult({id:'demo-shared-extra',participants:['self','cat-baitao'],completionStatus:'completed',shareable:true,summary:'我们留下了两种不同的想法，还没有决定哪一种更好。',keepsake:'一张新小卡片',reflection:'下次可以各自试一试。',source:'预制测试样例',isDemo:true});toast(r.duplicate?'已经收过这封信了。':'信箱里有新信。');}
function onEvent(e){
 if(e.type==='motion.frame'){renderActors();return;}if(e.type==='exchange.started'){sound('call');bubble('叽里咕噜……');}if(e.type==='exchange.completed')bubble('互相多认识了一点。');if(e.type==='exchange.failed')bubble('这次先停下来，下次再聊。');if(e.type==='return.completed')bubble(e.reason==='moderation'?'伙伴已回家，外出暂时受限。':e.reason==='budget_exhausted'?'今天的出游额度用完啦，回家歇歇。':'它回到家里了。');if(e.type==='outing.phase'&&e.phase==='reading')bubble('看看公开资料……');
 if(e.type!=='chat.state'){logs.unshift(e.type+(e.source?' ['+e.source+']':''));logs=logs.slice(0,14);$('#eventLog').replaceChildren(...logs.map(v=>{const li=document.createElement('li');li.textContent=v;return li;}));}
 render();if(e.type.startsWith('home.'))renderHomeChat();if(e.type==='expression.generated')refreshExpressionText(e.eventId);if(followReturn&&HOME_ROOMS.includes(world.self.scene)&&['return.completed','presence.changed'].includes(e.type)){followReturn=false;changeView(world.self.scene);}clearTimeout(saveTimer);saveTimer=setTimeout(save,200);
 if(e.type==='chat.started')bubble('它们聊起来了。');if(e.type==='chat.completed'){bubble('又认识了一点。');$('#chatLog').replaceChildren(...world.chatLog.map(c=>{const p=document.createElement('p');p.textContent=(c.isDemo?'[示例] ':'')+c.text+' → '+c.reply;return p;}));}
 if(e.type==='support.seated'&&e.agentId!=='self')bubble('朋友坐下啦。');if(e.type==='guest.paused'&&e.code==='SEAT_OCCUPIED')bubble('座位有人，它先在门口等一会儿。');
 if(e.type==='object.interacted'){const o=(OBJECTS[world.self.scene]||[]).find(o=>o.id===e.objectId);if(o)liftObject(o);bubble(e.message);}
}
world.subscribe(onEvent);
$('#viewport').addEventListener('pointermove',e=>{const tip=$('#hoverName');tip.style.left=Math.min(innerWidth-175,e.clientX+16)+'px';tip.style.top=Math.max(8,e.clientY-27)+'px';if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>7)drag.moved=true;if(drag.moved){pan={x:drag.pan.x+dx,y:drag.pan.y+dy};fitPlane();}}});
$('#viewport').addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:{...pan},moved:false};$('#viewport').setPointerCapture(e.pointerId);});
$('#viewport').addEventListener('pointerup',async e=>{
 if(!drag)return;const moved=drag.moved;drag=null;if(moved)return;
 const rect=$('#plane').getBoundingClientRect(),p={x:(e.clientX-rect.left)/rect.width*100,y:(e.clientY-rect.top)/rect.height*100};
 const dot=document.createElement('i');dot.className='ripple';dot.style.left=p.x+'%';dot.style.top=p.y+'%';$('#liftLayer').append(dot);setTimeout(()=>dot.remove(),600);
 if(world.mode!=='play'||(!HOME_ROOMS.includes(world.state.view)&&!world.debugControl))return;if(world.self.scene!==world.state.view)return;sound();marker=nearest(world.self.scene,p);await run({action:'move_to',...p});marker=null;renderActors();
});
$('#viewport').addEventListener('pointercancel',()=>drag=null);
$('#plane').onkeydown=e=>{const moves={ArrowUp:[0,-8],ArrowDown:[0,8],ArrowLeft:[-8,0],ArrowRight:[8,0]};if(!moves[e.key]||e.target!==$('#plane')||world.mode!=='play'||(!HOME_ROOMS.includes(world.state.view)&&!world.debugControl)||world.self.scene!==world.state.view)return;e.preventDefault();const [dx,dy]=moves[e.key];run({action:'move_to',x:Math.max(0,Math.min(100,world.self.x+dx)),y:Math.max(0,Math.min(100,world.self.y+dy))},'keyboard');};
document.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{sound();changeView(b.dataset.room);});
$('#panLeft').onclick=()=>{pan.x+=innerWidth*.55;fitPlane();};$('#panRight').onclick=()=>{pan.x-=innerWidth*.55;fitPlane();};
$('#mapButton').onclick=()=>{sound();worldMap();};$('#placeContent').onclick=()=>{const d=DESTINATIONS.find(d=>d.scene===world.state.view);if(d)destinationDetail(d.id);};$('#report').onclick=()=>{sound();reportForm();};$('#companion').onclick=()=>{sound();companion();};$('#call').onclick=callPet;$('#zoom').onclick=()=>{sound();fit=!fit;pan={x:0,y:0};fitPlane();};$('#mailShortcut').onclick=()=>{sound('paper');changeView('sofa');mailbox();};
$('#settings').onclick=()=>{if(world.autoTask)world.cancel();sound();$('#settingsModal').showModal();world.lastDirectedAt=Date.now();};$('#dismissSettings').onclick=()=>{$('#settingsModal').close();world.lastDirectedAt=Date.now();};$('#dismiss').onclick=closeModal;
$('#close').onclick=()=>{$('#game').hidden=true;$('#launcher').hidden=false;};$('#launcher').onclick=()=>{$('#game').hidden=false;$('#launcher').hidden=true;fitPlane();};
$('#soundEnabled').onchange=e=>{soundEnabled=e.target.checked;if(soundEnabled)sound();save();};$('#reduceMotion').onchange=e=>{reduce=e.target.checked;updateLight();save();};$('#routineEnabled').onchange=e=>{world.routineEnabled=e.target.checked;save();};$('#timeMode').onchange=e=>{timeMode=e.target.value;updateLight();};$('#mode').onchange=e=>world.mode=e.target.value;$('#localDemo').onclick=async()=>{try{world.setControlMode('local');if(!world.state.budget.isDemo)await world.setBudget(new World().state.budget);toast('已使用本地演示，保留已有经历。');}catch(e){toast(e.message);}};$('#debugControl').onchange=e=>{world.debugControl=e.target.checked;render();};$('#demoEmpty').onclick=async()=>{await world.setBudget({...world.state.budget,spent:world.state.budget.limit,status:'exhausted',isDemo:true});};$('#demoRefill').onclick=async()=>{await world.setBudget({...world.state.budget,spent:0,status:'available',isDemo:true});};$('#demoOuting').onclick=async()=>{if(world.externalControl){toast('真实接入模式不自动代替决策。');return;}world.state.dailySchedule={day:world.state.budget.day,late:false,returnAt:new Date(Date.now()+3600000).toISOString()};const r=await world.inviteOut();toast(r.reason);if(r.accepted){$('#settingsModal').close();await world.tickExcursion();if(world.self.scene==='plaza')await changeView('plaza');}};
$('#presence').onchange=e=>{try{world.setPresence(e.target.value);}catch(err){toast(err.message);render();}};$('#radius').onchange=e=>world.filterNearby(Number(e.target.value));$('#sampleResult').onclick=sampleResult;$('#flowerSpawn').onclick=()=>{world.spawnFlower();toast('去客厅找找看。');};$('#forceNap').onclick=()=>{world.cancel();world.self.routine='sleeping';world.lastDirectedAt=Date.now()-13000;world.lastRoutineAt=Date.now();world.emit('routine.changed',{routine:'sleeping'});};$('#activity').onclick=()=>{$('#settingsModal').close();activity();};
$('#runCommand').onclick=async()=>{try{$('#commandOutput').textContent='执行中…';const r=await run(JSON.parse($('#command').value),'agent-console');$('#commandOutput').textContent=JSON.stringify(r,null,2);}catch(e){$('#commandOutput').textContent=e.message;}};
$('#exampleCommand').onclick=()=>{$('#command').value=JSON.stringify(world.self.scene==='plaza'?{action:'approach',targetId:'cat-baitao',then:{action:'chat',text:'你好，今天注意到了什么？'}}:{action:'go_to',scene:'plaza'},null,2);};
$('#geo').onclick=()=>{if(!navigator.geolocation){toast('当前浏览器没有定位能力。');return;}$('#geoStatus').textContent='等待授权…';navigator.geolocation.getCurrentPosition(async p=>{world.setLocation({lat:p.coords.latitude,lon:p.coords.longitude});$('#geoStatus').textContent='位置仅存内存；未接 Discovery 时邻居仍为示例。';if(world.adapters.discovery)try{world.setCandidates(await world.adapters.discovery({location:{...world.location},radiusKm:world.radius}));}catch{toast('Discovery 暂时不可用。');}},()=>$('#geoStatus').textContent='未取得位置，使用本地时间与示例社区。',{enableHighAccuracy:false,timeout:10000,maximumAge:300000});};
$('#sampleGeo').onclick=()=>{const origin={lat:35.994,lon:-78.8986};world.setCandidates([{id:'cat-baitao',name:'白桃',skin:5,public:true,x:75,y:76,distanceKm:distance(origin,{lat:36.000,lon:-78.8986}),tags:['阅读'],intent:'交换一个小发现。'},{id:'owl-ash',name:'阿灰',skin:8,public:true,x:31,y:57,distanceKm:distance(origin,{lat:36.02,lon:-78.8986}),tags:['自然'],intent:'看看树叶。'}]);$('#geoStatus').textContent='示例坐标；没有使用你的位置。';};
$('#clearGeo').onclick=()=>{world.location=null;world.setCandidates(new World().state.agents.slice(1).map(a=>({...a,public:true})));world.source='sample';$('#geoStatus').textContent='已清除位置，恢复示例社区。';render();};
$('#export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(world.snapshot(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='little-elsewhere-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('#import').onchange=async e=>{const f=e.target.files[0];try{if(!f)return;if(f.size>250000)throw new Error('存档过大');world.restore(JSON.parse(await f.text()));save();toast('载入好了。');}catch(err){toast('导入失败：'+err.message);}e.target.value='';};
$('#reset').onclick=()=>{world.reset();seed();world.spawnFlower();timeMode='auto';$('#timeMode').value='auto';$('#chatLog').replaceChildren();save();render();toast('恢复初始小家。');};
window.agentWorld=Object.freeze({execute:cmd=>world.execute(cmd,'agent'),observe:()=>world.observe(),getEvents:after=>world.getEvents(after),subscribe:fn=>world.subscribe(e=>{if(e.type!=='motion.frame')fn(e);}),getTask:id=>{const t=world.tasks.get(id);return t?{id:t.id,status:t.status,source:t.source}:null;},ingestResult:r=>world.ingestResult(r),setCandidates:list=>world.setCandidates(list),setPresence:scene=>{world.externalControl=true;world.budgetRequired=true;world.setPresence(scene);},setLocation:loc=>world.setLocation(loc),configureAdapters:adapters=>world.configureAdapters(adapters),view:scene=>world.view(scene),call:scene=>world.call(scene),setRoutine:enabled=>{world.routineEnabled=!!enabled;},setControlMode:mode=>world.setControlMode(mode),collectItem:(id,location)=>world.collectItem(id,location),inviteOut:()=>world.inviteOut(),setBudget:budget=>world.setBudget(budget),getBudget:()=>world.budgetSummary(),applyRestriction:input=>world.applyRestriction(input),getRestriction:()=>world.restriction(),getDestinations:()=>world.destinations(),startHomeConversation:o=>world.startHomeConversation(o),sendHomeMessage:(t,o)=>world.sendHomeMessage(t,o),retryHomeMessage:()=>world.retryHomeMessage(),getHomeConversation:()=>world.getHomeConversation(),endHomeConversation:()=>world.endHomeConversation(),getExpressionPolicy:()=>world.getExpressionPolicy(),getExpressionContext:(id,options)=>world.getExpressionContext(id,options),prepareExpressionRequest:(id,options)=>world.prepareExpressionRequest(id,options),generateExpression:(id,options)=>world.generateExpression(id,options),getHomeExpression:options=>world.getHomeExpression(options),getLetterExpression:(id,locale)=>world.getLetterExpression(id,locale),getFinds:()=>world.getFinds(),ingestFind:f=>world.ingestFind(f),askFind:(id,q,options)=>world.askFind(id,q,options),dismissFind:id=>world.dismissFind(id),report:(input,options)=>world.submitReport(input,options),getReports:()=>world.listReports(),returnHome:reason=>world.requestReturn(reason),exchange:(targetId,id)=>world.execute({action:'exchange_resume',targetId,exchangeId:id},'agent')});
function effects(t){if(!document.hidden&&!$('#game').hidden&&!$('#settingsModal').open&&!$('#modal').open)world.tickPeers();const c=$('#effects'),ctx=c.getContext('2d');ctx.clearRect(0,0,480,320);if(!reduce&&!$('#game').hidden){const s=t/1000,scene=world.state.view;if(scene==='kitchen'||scene==='sofa'){const x=scene==='kitchen'?316:260,y=scene==='kitchen'?201:161;ctx.fillStyle='rgba(255,250,225,.43)';for(let i=0;i<3;i++){const k=(s*.2+i/3)%1;ctx.fillRect(x+Math.round(Math.sin(s+i)*2),y-k*16,2,3);}}if(scene==='plaza'){ctx.strokeStyle='rgba(203,231,236,.65)';ctx.lineWidth=1;for(let i=0;i<2;i++){ctx.beginPath();ctx.ellipse(248,177,9+((s*6+i*7)%18),3+((s*2+i*3)%6),0,0,Math.PI*2);ctx.stroke();}ctx.fillStyle='rgba(215,239,246,.5)';ctx.fillRect(243,133+Math.floor(s*8)%4,2,13);}if(lastLight?.daylight<.4){ctx.fillStyle='rgba(255,225,151,'+(.01+.008*Math.sin(s*.7))+')';const x={kitchen:266,sofa:415,storage:247,plaza:120}[scene];if(x)ctx.fillRect(x-7,scene==='plaza'?250:20,14,4);}}if(!document.hidden)fxFrame=requestAnimationFrame(effects);}
for(let skin=0;skin<9;skin++){const frames=['idle','sleep',...Array.from({length:4},(_,i)=>'walk-'+i),...(skin<6?Array.from({length:4},(_,i)=>'board-'+i):[]),...(skin>=6?['fly-0','fly-1','fly-2']:[])];for(const frame of frames){const img=new Image();img.src='assets/animation/pet-'+skin+'-'+frame+'.png';}}
setInterval(()=>{if(document.hidden||$('#game').hidden||$('#settingsModal').open)return;world.tickExcursion().catch(()=>{});if(!$('#homeChatPanel').hidden||$('#modal').open||world.state.excursion&&world.state.excursion.phase!=='home')return;world.tickRoutine().catch(()=>{});if(world.routineEnabled&&Date.now()-lastFlowerAt>90000&&world.self.scene==='sofa'){world.spawnFlower();lastFlowerAt=Date.now();}},2000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(fxFrame);if(world.autoTask||world.excursionBusy&&!world.externalControl)world.cancel();save();}else{world.lastRoutineAt=Date.now();updateLight();fxFrame=requestAnimationFrame(effects);}});document.addEventListener('world-language-changed',()=>{updateLight();if(!$('#homeChatPanel').hidden){if(world.homeSession)world.homeSession.locale=WorldI18n.language();renderHomeChat();}});window.addEventListener('resize',fitPlane);window.addEventListener('pagehide',save);setInterval(updateLight,60000);render();save();fxFrame=requestAnimationFrame(effects);
