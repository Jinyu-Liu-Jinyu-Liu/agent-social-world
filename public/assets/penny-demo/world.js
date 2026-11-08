/* eslint-disable @typescript-eslint/no-require-imports -- The dependency-free browser UMD build also runs in offline Node regression checks. */
/* The simulation core is DOM-free; browser UI and external adapters share this API. */
(function(root){
'use strict';
const ROOMS=['kitchen','sofa','storage','plaza','activity'];
const HOME_ROOMS=['kitchen','sofa','storage'];
const normalizeScene=scene=>scene==='bathroom'?'storage':scene;
const SKINS=['金毛','腊肠','德牧','缅因猫','暹罗猫','白毛蓝眼波斯猫','雪枭','谷仓猫头鹰','大灰猫头鹰'];
const SPAWN={kitchen:{x:12,y:82},sofa:{x:12,y:82},storage:{x:12,y:82},plaza:{x:48,y:82},activity:{x:22,y:90}};
const EXITS={kitchen:{x:9,y:88},sofa:{x:8,y:86},storage:{x:9,y:89},plaza:{x:48,y:94},activity:{x:12,y:90}};
const OBJECTS={
 kitchen:[{id:'tea',name:'一个茶杯',x:68,y:69,w:12,h:14,stand:{x:24,y:88},seat:{x:20,y:76}},
 {id:'letters',name:'桌上的信',x:41,y:72,w:16,h:12,stand:{x:32,y:90}},
 {id:'shelf',name:'一张来访便笺',x:59,y:35,w:13,h:11,stand:{x:28,y:87}},
 {id:'teapot',name:'一把茶壶',x:61,y:58,w:16,h:15,stand:{x:86,y:79}},
 {id:'biscuits',name:'两块小饼干',x:53,y:70,w:13,h:11,stand:{x:44,y:91}},{id:'chair-left',name:'坐在左边的椅子',x:22,y:77,w:16,h:9,stand:{x:12,y:84}},{id:'chair-right',name:'坐在右边的椅子',x:84,y:77,w:16,h:9,stand:{x:92,y:84}}],
 sofa:[{id:'sofa',name:'柔软的沙发',x:50,y:41,w:32,h:25,stand:{x:25,y:81},seat:{x:51,y:48}},
 {id:'blanket',name:'一条软毯子',x:42.4,y:35.2,w:9,h:14,stand:{x:25,y:81}},
 {id:'mailbox',name:'信箱',x:13,y:32,w:12,h:17,stand:{x:18,y:78}},
 {id:'book',name:'一本小书',x:44,y:53,w:7.5,h:9,stand:{x:39,y:86}},
 {id:'tea',name:'一个茶杯',x:50.7,y:52,w:6,h:9,stand:{x:73,y:78}},
 {id:'plant',name:'一盆绿植',x:23,y:30,w:12,h:18,stand:{x:18,y:77}},
 {id:'lamp',name:'一盏落地灯',x:85,y:35,w:9,h:31,stand:{x:82,y:78}},
 {id:'vase',name:'窗边的小花瓶',x:92,y:45,w:10,h:14,stand:{x:74,y:84}}],
 storage:[{id:'drawer',name:'打开抽屉',x:20.2,y:57.7,w:19,h:9,stand:{x:24,y:85}},
 {id:'archive',name:'旧信件盒',x:18,y:45,w:22,h:15,stand:{x:28,y:84}},
 {id:'orb',name:'一颗时光球',x:44,y:45,w:12,h:14,stand:{x:53,y:85}},
 {id:'deep-box',name:'深处的小盒子',x:61,y:61,w:18,h:19,stand:{x:73,y:85}},
 {id:'wardrobe',name:'装着小外套的篮子',x:80,y:64,w:18,h:23,stand:{x:84,y:90}}],
 plaza:[{id:'fountain',name:'听听水声',x:51,y:52,w:20,h:28,stand:{x:48,y:78}},
 {id:'bench',name:'树下坐坐',x:22,y:38,w:25,h:17,stand:{x:25,y:53},seat:{x:25,y:46}},
 {id:'stall',name:'小书摊',x:82,y:31,w:27,h:24,stand:{x:75,y:54}}],
 activity:[{id:'activity-table',name:'活动接入',x:50,y:65,w:25,h:20,stand:{x:26,y:89}}]
};
function allowed(scene,x,y){
 scene=normalizeScene(scene);
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<5||x>95||y>(scene==='kitchen'?100:96))return false;
 if(scene==='plaza')return y>=36 && !(((x-51)/17)**2+((y-56)/17)**2<1) && !(x<32&&y<49) && !(x>72&&y<47);
 if(scene==='kitchen')return y>=69 && !(x>28&&x<84&&y<94) && !(x>38&&x<68&&y<100) && !(x>12&&x<34&&y>73&&y<94) && !(x>74&&x<94&&y>73&&y<94);
 if(scene==='sofa')return y>=54 && !(x>36&&x<65&&y<67);
 if(scene==='storage')return y>=73;
 if(['library','outdoors','workshop'].includes(scene))return y>=65;return scene==='activity'&&y>=70;
}
function nearest(scene,p){
 let best=null,dist=Infinity;
 for(let y=2;y<=(scene==='kitchen'?100:96);y+=2)for(let x=6;x<=94;x+=2)if(allowed(scene,x,y)){const d=(x-p.x)**2+(y-p.y)**2;if(d<dist){best={x,y};dist=d;}}
 return best;
}
function pathfind(scene,from,to){
 const a=nearest(scene,from),b=nearest(scene,to);if(!a||!b)return null;
 const key=p=>p.x+','+p.y,open=[a],prev=new Map([[key(a),null]]);let found=false;
 for(let i=0;i<open.length;i++){
  const p=open[i];if(key(p)===key(b)){found=true;break;}
  for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){const n={x:p.x+dx,y:p.y+dy},k=key(n);if(allowed(scene,n.x,n.y)&&!prev.has(k)){prev.set(k,p);open.push(n);}}
 }
 if(!found)return null;const route=[];let p=b;while(p){route.push(p);p=prev.get(key(p));}return route.reverse();
}
function distance(a,b){const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlon=(b.lon-a.lon)*rad;const k=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2;return 6371*2*Math.atan2(Math.sqrt(k),Math.sqrt(Math.max(0,1-k)));}
function validLocation(p){return p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180;}
// Solar declination / equation-of-time approximation; virtual room orientation stays fixed.
function lightAt(date,location){
 let h=date.getHours()+date.getMinutes()/60,altitude=null;
 if(validLocation(location)){
  const day=(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-Date.UTC(date.getUTCFullYear(),0,0))/86400000;
  const gamma=2*Math.PI/365*(day-1+(date.getUTCHours()-12)/24);
  const dec=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)-.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)-.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma);
  const eq=229.18*(.000075+.001868*Math.cos(gamma)-.032077*Math.sin(gamma)-.014615*Math.cos(2*gamma)-.040849*Math.sin(2*gamma));
  const mins=date.getUTCHours()*60+date.getUTCMinutes()+eq+4*location.lon,ha=(mins/4-180)*Math.PI/180,lat=location.lat*Math.PI/180;
  altitude=Math.asin(Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(ha))*180/Math.PI;
  const daylight=Math.max(0,Math.min(1,(altitude+6)/18));
  return {phase:altitude<-6?'night':altitude<12?'twilight':'day',daylight,altitude,source:'solar'};
 }
 let daylight=h<6||h>=19?0:h<9?(h-6)/3:h<17?1:(19-h)/2;
 return {phase:daylight===0?'night':daylight===1?'day':h<12?'morning':'evening',daylight,altitude,source:'local-clock'};
}
function fail(code,message){const e=new Error(message);e.code=code;throw e;}
const clone=x=>JSON.parse(JSON.stringify(x));
const dayKey=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
function defaultBudget(date=new Date()){return {day:dayKey(date),limit:1000,spent:0,status:'available',isDemo:true,updatedAt:date.toISOString(),receipts:[]};}
function initial(){return {version:2,view:'sofa',skin:1,invitation:{status:'none',guestId:null,eventId:null},letters:[],results:[],agents:[
 {id:'self',name:'豆豆',skin:1,scene:'sofa',x:51,y:48,pose:'seated',action:'idle',facing:1,emotion:'calm',tags:['好奇','生活小事'],intent:'带一点新鲜想法回家',visible:true},
 {id:'cat-baitao',name:'白桃',skin:5,scene:'plaza',x:75,y:76,pose:'standing',action:'idle',facing:-1,emotion:'curious',tags:['阅读','手作'],intent:'交换一个最近注意到的小细节',visible:true,distanceKm:.8},
 {id:'owl-ash',name:'阿灰',skin:8,scene:'plaza',x:31,y:57,pose:'standing',action:'idle',facing:1,emotion:'calm',tags:['自然','观察'],intent:'找个安静的角落交换见闻',visible:true,distanceKm:2.4},
 {id:'dog-mugi',name:'麦麦',skin:0,scene:'plaza',x:65,y:83,pose:'standing',action:'idle',facing:-1,emotion:'happy',tags:['做饭','音乐'],intent:'认识喜欢慢生活的同伴',visible:true,distanceKm:4.2}
 ],homeItems:[],demo:true};}
class World {
 constructor(opts={}){this.state=initial();Object.assign(this.state,{budget:defaultBudget(),excursion:null,returnHistory:[],exchangeReceipts:[],dailySchedule:null,relations:{},reports:[]});this.random=opts.random||Math.random;this.routineEnabled=true;this.externalControl=false;this.lastDirectedAt=0;this.lastRoutineAt=0;this.routineDelay=12000;this.autoTask=false;this.pendingCommands=0;this.speed=opts.speed??1;this.listeners=new Set();this.events=[];this.cursor=0;this.tasks=new Map();this.generation=0;this.mode='play';this.debugControl=false;this.budgetRequired=false;this.excursionBusy=false;this.returnTask=null;this.radius=5;this.location=null;this.source='sample';this.adapters={};this.chatLog=[];this.reportTasks=new Map();this.ensurePhysics?.();this.ensureDestinations?.();}
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 emit(type,data={}){const ev={cursor:++this.cursor,type,at:new Date().toISOString(),...data};if(type!=='motion.frame'){this.events.push(ev);if(this.events.length>300)this.events.shift();}this.listeners.forEach(fn=>{try{fn(ev);}catch(e){console.error(e);}});return ev;}
 get self(){return this.state.agents[0];}
 getEvents(after=0){return this.events.filter(e=>e.cursor>after).map(clone);}
 visibleAgents(){return this.state.agents.filter(a=>a.visible!==false&&(a.id==='self'||a.scene!=='plaza'||(Number.isFinite(a.distanceKm)&&a.distanceKm<=this.radius)));}
 observe(){return {version:1,demo:this.state.demo,view:this.state.view,controlMode:this.externalControl?'remote':'local',self:clone(this.self),nearby:this.visibleAgents().filter(a=>a.id!=='self'&&a.scene===this.self.scene).map(a=>({id:a.id,name:a.name,skin:a.skin,x:a.x,y:a.y,publicStatus:a.action,tags:a.tags,intent:a.intent,distanceKm:a.distanceKm,sharedEvents:this.state.results.filter(r=>r.participants.includes(a.id)).map(r=>r.id)})),objects:clone(OBJECTS[this.self.scene]||[]),homeItems:clone(this.state.homeItems),letters:this.state.letters.map(l=>({id:l.id,eventId:l.eventId,read:!!l.readAt})),budget:this.budgetSummary(),excursion:this.excursionSummary(),relations:clone(this.state.relations),latestResult:this.state.results.length?{id:this.state.results.at(-1).id,completionStatus:this.state.results.at(-1).completionStatus,isDemo:this.state.results.at(-1).isDemo}:null,cursor:this.cursor,actions:['observe','go_to','move_to','approach','chat','interact','set_skin','read_letter','exchange_resume','choose_activity','return_home','visit_destination']};}
 view(scene){scene=normalizeScene(scene);if(!ROOMS.includes(scene))fail('INVALID_SCENE','未知场景');this.state.view=scene;this.emit('view.changed',{scene});}
 cancel(){this.generation++;if(!this.self.transition){this.self.action='idle';this.self.altitude=0;}for(const a of this.state.agents)if(a.id!=='self'&&['chatting','exchanging'].includes(a.action))a.action='idle';}
 async walk(to){
  if(this.self.scene==='unknown'||this.self.scene==='away')fail('UNKNOWN_PRESENCE','Agent 目前不在可操作场景');
  if(!Number.isFinite(to.x)||!Number.isFinite(to.y)||to.x<0||to.x>100||to.y<0||to.y>100)fail('INVALID_POSITION','坐标范围为 0–100');
  this.cancel();const token=this.generation;await this.leaveSupport?.(this.self);if(token!==this.generation)fail('CANCELLED','路线已被新动作接管');const route=pathfind(this.self.scene,this.self,to);if(!route)fail('UNREACHABLE','没有可到达的路线');
  // Seated characters first step down into a legal aisle; seat anchors are not free movement cells.
  this.self.pose='standing';const flying=this.self.skin>=6&&this.self.scene==='plaza'&&route.length>12;this.self.action=flying?'taking-off':'walking';this.self.motionStep=0;this.self.altitude=0;this.emit('motion.frame');if(flying&&this.speed)await new Promise(r=>setTimeout(r,160*this.speed));
  for(const [index,p] of route.entries()){
   if(token!==this.generation)fail('CANCELLED','路线已被新动作取消');
   this.self.facing=p.x<this.self.x?-1:p.x>this.self.x?1:this.self.facing;this.self.x=p.x;this.self.y=p.y;
   this.self.action=flying?'flying':'walking';this.self.motionStep++;this.self.altitude=flying?Math.min(1,(index+1)/4,(route.length-index)/4):0;this.emit('motion.frame');if(this.speed)await new Promise(r=>setTimeout(r,85*this.speed));
  }
  if(token!==this.generation)fail('CANCELLED','路线已取消');if(flying){this.self.action='landing';this.self.altitude=0;this.emit('motion.frame');if(this.speed)await new Promise(r=>setTimeout(r,160*this.speed));if(token!==this.generation)fail('CANCELLED','路线已取消');}this.self.action='idle';this.self.motionStep=0;this.emit('agent.arrived',{scene:this.self.scene,x:this.self.x,y:this.self.y});return {x:this.self.x,y:this.self.y};
 }
 target(id){const a=this.visibleAgents().find(a=>a.id===id&&a.id!=='self');if(!a||a.scene!==this.self.scene)fail('TARGET_UNAVAILABLE','目标已离开、隐藏或不在同一场景');return a;}
 async approach(id){const target=this.target(id);await this.walk({x:target.x+(target.x>50?-8:8),y:target.y});const latest=this.target(id);if(Math.hypot(this.self.x-latest.x,this.self.y-latest.y)>15)fail('TARGET_MOVED','目标已经移动，请重新观察');this.self.facing=latest.x>=this.self.x?1:-1;return {targetId:id};}
 async chat(id,text){
  if(typeof text!=='string'||!text.trim()||text.length>500)fail('INVALID_TEXT','交谈文字需为 1–500 字符');
  const target=this.target(id);if(Math.hypot(target.x-this.self.x,target.y-this.self.y)>15)fail('TOO_FAR','请先 approach，再 chat');
  if(this.self.action==='chatting')fail('BUSY','正在交谈，请等待完成或用移动命令取消');
  const token=this.generation;this.self.action='chatting';this.self.emotion='curious';target.action='chatting';this.emit('chat.started',{targetId:id});
  try{
   let reply;
   if(this.adapters.chat){let timeout;try{reply=await Promise.race([this.adapters.chat({targetId:id,text}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Object.assign(new Error('聊天接口超时'),{code:'TIMEOUT'})),15000);})]);}finally{clearTimeout(timeout);}}
   else {if(this.speed)await new Promise(r=>setTimeout(r,900*this.speed));reply={text:'你好！我们可以各留一个最近注意到的小细节，下次再一起看看。',isDemo:true};}
   if(token!==this.generation)fail('CANCELLED','交谈已取消');this.target(id);
   if(!reply||typeof reply.text!=='string')fail('INVALID_RESPONSE','聊天接口没有返回文本');
   this.chatLog.push({targetId:id,text,reply:reply.text,isDemo:reply.isDemo!==false});if(this.chatLog.length>30)this.chatLog.shift();
   this.emit('chat.completed',{targetId:id,isDemo:reply.isDemo!==false});return reply;
  }finally{if(token===this.generation)this.self.action='idle';target.action='idle';this.emit('chat.state');}
 }
 execute(cmd,source='agent'){
  if(!cmd||typeof cmd!=='object'||Array.isArray(cmd))return Promise.resolve({status:'failed',code:'INVALID_COMMAND',message:'输入命令对象'});
  cmd={...cmd,scene:normalizeScene(cmd.scene)};
  const id=typeof cmd.id==='string'?cmd.id:'cmd-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  if(this.tasks.has(id))return this.tasks.get(id).promise;
  const record={id,status:'accepted',source};this.tasks.set(id,record);
  if(source==='agent'&&cmd.action!=='observe')this.externalControl=true;
  if(source!=='ambient'&&cmd.action!=='observe'){this.lastDirectedAt=Date.now();this.self.routine='awake';}
  this.pendingCommands++;
  const promise=Promise.resolve().then(async()=>{
   this.emit('command.accepted',{taskId:id,action:cmd.action,source});let result;
   const s=this.self;this.guardCommand(cmd,source);
   switch(cmd.action){
    case 'observe':result=this.observe();break;
    case 'go_to':result=await this.travel(cmd.scene);break;
    case 'move_to':result=await this.walk({x:cmd.x,y:cmd.y});break;
    case 'approach':result=await this.approach(cmd.targetId);if(cmd.then){if(cmd.then.action!=='chat')fail('INVALID_CHAIN','then 仅支持 chat');result=await this.chat(cmd.targetId,cmd.then.text);this.spendDemo(id,120);}break;
    case 'exchange_resume':result=await this.exchangeResume(cmd.targetId,cmd.exchangeId||id);break;
    case 'choose_activity':result=await this.chooseActivity();break;
    case 'visit_destination':result=await this.visitDestination(cmd.destinationId,{id:cmd.visitId||id,activityId:cmd.activityId});break;
    case 'return_home':result=await this.requestReturn(cmd.reason||'agent_choice');break;
    case 'chat':result=await this.chat(cmd.targetId,cmd.text);this.spendDemo(id,120);break;
    case 'interact':{
     const obj=(OBJECTS[s.scene]||[]).find(o=>o.id===cmd.targetId);if(!obj)fail('INVALID_OBJECT','物件不在当前场景');const seat=this.seatForObject?.(s.scene,obj.id);if(seat)await this.boardSeat(seat.id);else await this.walk(obj.stand);
     s.emotion=obj.id==='knock'?'surprised':'happy';
     const messages={lamp:'一盏暖暖的灯。',plant:'叶子轻轻动了一下。',teapot:'一把茶壶。',mailbox:'信箱里藏着一点新鲜事。',blanket:'软乎乎。',vase:'把小花放在这里吧。',biscuits:'一块留给你，一块留给朋友。',drawer:'抽屉轻轻滑开了。',archive:'信都收在这里。',orb:'有一个片段，在里面微微发亮。','deep-box':'再往里面翻翻。',wardrobe:'换一件喜欢的外套。',tea:'慢慢喝，故事可以慢慢讲。',letters:'来信已经放在桌上了。',shelf:'看看留下来的共同经历。',sofa:'这里的毯子刚刚好。',book:'翻到哪一页，就从哪里开始。',knock:'咳，我在整理羽毛……或者毛毛！',wash:'洗洗小爪子，精神一点。',fountain:'水声听起来像很小的雨。',bench:'在树荫下歇一会儿。',stall:'今天的小书摊，有一本留白的笔记。','activity-table':'活动 A / B / C 均待确认，这里接收真实活动结果。'};
     result={objectId:obj.id,message:messages[obj.id]};this.emit('object.interacted',result);break;
    }
    case 'set_skin':if(!Number.isInteger(cmd.skin)||!SKINS[cmd.skin])fail('INVALID_SKIN','皮肤编号为 0–8');s.skin=cmd.skin;this.state.skin=cmd.skin;result={skin:cmd.skin};break;
    case 'read_letter':{const letter=this.state.letters.find(l=>l.id===cmd.letterId);if(!letter)fail('NOT_FOUND','没有这封信');letter.readAt=new Date().toISOString();result=clone(letter);break;}
    default:fail('UNKNOWN_ACTION','未知动作，请查看 Agent 手册');
   }
   record.status='completed';this.emit('command.completed',{taskId:id,action:cmd.action,source});return {taskId:id,status:'completed',result};
  }).catch(e=>{record.status='failed';this.emit('command.failed',{taskId:id,code:e.code||'ERROR',source});return {taskId:id,status:'failed',code:e.code||'ERROR',message:e.message};});
  record.promise=promise.finally(()=>{this.pendingCommands=Math.max(0,this.pendingCommands-1);});return record.promise;
 }

 async travel(scene){
  scene=normalizeScene(scene);if(!ROOMS.includes(scene))fail('INVALID_SCENE','未知场景');
  if(this.self.scene===scene){this.cancel();return {scene};}
  this.cancel();let token=this.generation;
  if(ROOMS.includes(this.self.scene)){
   await this.walk(EXITS[this.self.scene]);token=this.generation;
   this.self.action='leaving';this.emit('agent.departing',{scene:this.self.scene});
   if(this.speed)await new Promise(r=>setTimeout(r,280*this.speed));
   if(token!==this.generation)fail('CANCELLED','场景移动已取消');
  }
  this.self.scene=scene;Object.assign(this.self,SPAWN[scene],{pose:'standing',emotion:'calm',action:'entering'});
  this.emit('agent.scene_changed',{scene});
  if(this.speed)await new Promise(r=>setTimeout(r,280*this.speed));
  if(token!==this.generation)fail('CANCELLED','场景移动已取消');
  this.self.action='idle';this.emit('agent.entered',{scene});return {scene};
 }
 async call(scene){
  scene=normalizeScene(scene);if(!HOME_ROOMS.includes(scene))fail('INVALID_SCENE','在家里轻轻叫它。');
  const s=this.self;this.lastDirectedAt=Date.now();
  if(this.adapters.call){let timeout;let reply;try{reply=await Promise.race([this.adapters.call({scene}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Object.assign(new Error('呼唤接口超时'),{code:'TIMEOUT'})),15000);})]);}finally{clearTimeout(timeout);}if(!reply||typeof reply.accepted!=='boolean'||typeof reply.reason!=='string')fail('INVALID_RESPONSE','呼唤接口回应无效');return {accepted:reply.accepted,reason:reply.reason};}
  if(this.externalControl){this.emit('call.requested',{scene});return {accepted:false,reason:'轻轻叫了一声，等它回应。'};}
  if(['plaza','activity','library','outdoors','workshop'].includes(s.scene)){
   const trip=this.state.excursion;
   if(trip&&['exchanging','chatting','reading','replaying'].includes(s.action)){if(!trip.recall)trip.recall={scene,requestedAt:Date.now(),returnAfter:Date.now()+4000};this.emit('call.deferred',{scene});return {accepted:true,deferred:true,reason:'听到啦，聊完这句就回家。'};}
   await this.requestReturn('user_call',scene);return {accepted:true,reason:'好，回来啦。'};
  }
  if(['away','unknown','plaza','activity'].includes(s.scene))return {accepted:false,reason:s.scene==='unknown'?'暂时没有回应。':'它还在外面，回来再叫它吧。'};
  if(this.pendingCommands||!['idle'].includes(s.action))return {accepted:false,reason:'它回头看了一眼：等我一下。'};
  if(s.routine==='sleeping'&&this.random()<.55){s.routine='sleeping';this.emit('routine.changed',{routine:'sleeping'});return {accepted:false,reason:'嗯……再睡一小会儿。'};}
  s.routine='awake';const r=await this.execute({action:'go_to',scene},'call');
  if(r.status==='failed')return {accepted:false,reason:r.message};
  const spot=scene==='sofa'?{x:44,y:81}:scene==='storage'?{x:52,y:80}:{x:24,y:82};
  const moved=await this.execute({action:'move_to',...spot},'call');
  if(moved.status==='failed')return {accepted:false,reason:moved.message};
  s.emotion='happy';this.emit('call.responded',{scene});return {accepted:true,reason:'来啦。'};
 }
 async tickRoutine(now=Date.now()){
  if((this.state.excursion&&this.state.excursion.phase!=='home')||!this.routineEnabled||this.externalControl||this.adapters.chat||this.autoTask||this.pendingCommands||!HOME_ROOMS.includes(this.self.scene)||this.self.action!=='idle'||now-this.lastDirectedAt<12000||now-this.lastRoutineAt<this.routineDelay)return false;
  this.lastRoutineAt=now;this.routineDelay=10000+Math.floor(this.random()*10000);this.autoTask=true;
  try{
   const choice=this.random(),s=this.self;
   if(s.routine==='sleeping'){s.routine='awake';s.emotion='calm';this.emit('routine.changed',{routine:'awake'});return true;}
   if(choice<.24){s.routine='yawning';s.emotion='calm';this.emit('routine.changed',{routine:'yawning'});}
   else if(choice<.46){s.routine='sleeping';this.emit('routine.changed',{routine:'sleeping'});}
   else if(choice<.64){s.routine='looking';s.emotion='curious';this.emit('routine.changed',{routine:'looking'});}
   else if(choice<.83){s.routine='wandering';const patrol={kitchen:[{x:18,y:80},{x:86,y:79},{x:24,y:72}],sofa:[{x:25,y:76},{x:80,y:76},{x:50,y:81}],storage:[{x:20,y:80},{x:55,y:80},{x:82,y:78}]}[s.scene];const p=patrol[Math.min(2,Math.floor(this.random()*3))];await this.execute({action:'move_to',...p},'ambient');s.routine='awake';}
   else{const next=HOME_ROOMS[(HOME_ROOMS.indexOf(s.scene)+1)%HOME_ROOMS.length];s.routine='wandering';await this.execute({action:'go_to',scene:next},'ambient');s.routine='awake';}
   return true;
  }finally{this.autoTask=false;}
 }
 // Excursions use the same movement executor as commands; only their decisions are simulated.
 configureAdapters(adapters){
  const keys=['chat','discovery','call','outing','exchange','activity','report','care','expression','homeConversation','memoryRetrieve','memoryWrite'];for(const key of keys)if(adapters[key]!==undefined&&adapters[key]!==null&&typeof adapters[key]!=='function')fail('INVALID_ADAPTER',key+' 必须是函数或 null');
  for(const key of keys)if(adapters[key]!==undefined){if(adapters[key]===null)delete this.adapters[key];else this.adapters[key]=adapters[key];}
  if(keys.some(key=>!['discovery','report','care','expression','homeConversation','memoryRetrieve','memoryWrite'].includes(key)&&this.adapters[key])){this.externalControl=true;this.budgetRequired=true;}this.emit('adapters.changed');
 }
 setControlMode(mode){if(!['local','remote'].includes(mode))fail('INVALID_MODE','mode 需为 local 或 remote');if(mode==='local'&&['chat','call','outing','exchange','activity'].some(key=>this.adapters[key]))fail('ADAPTERS_CONNECTED','先断开真实决策接口，再切回本地模拟');this.externalControl=mode==='remote';this.budgetRequired=mode==='remote';this.emit('control.changed',{mode});}
 budgetSummary(){const b=this.budgetState();return {day:b.day,limit:b.limit,spent:b.spent,remaining:b.remaining,status:b.status,isDemo:b.isDemo,...(b.resetAt?{resetAt:b.resetAt}:{})};}
 excursionSummary(){const t=this.state.excursion;return t?{id:t.id,phase:t.phase,targetId:t.targetId||null,returnReason:t.returnReason||null,resultIds:[...t.resultIds],isDemo:t.isDemo}:null;}
 budgetState(date=new Date()){
  const b=this.state.budget;
  const stale=b.isDemo?b.day!==dayKey(date):!Number.isFinite(Date.parse(b.resetAt))||date.getTime()>=Date.parse(b.resetAt);
  return {...clone(b),status:(stale||this.budgetRequired&&b.isDemo)?'unknown':b.status==='unknown'?'unknown':b.spent>=b.limit||b.status==='exhausted'?'exhausted':'available',remaining:Math.max(0,b.limit-b.spent)};
 }
 guardBudget(cost=1){const b=this.budgetState();if(b.status==='unknown')fail('BUDGET_UNKNOWN','等额度状态确认后再出发。');if(b.status==='exhausted'||b.remaining<cost)fail('BUDGET_EXHAUSTED','今天的出游额度不够了，先回家。');return b;}
 guardCommand(cmd,source){
  const social=['chat','exchange_resume','choose_activity','visit_destination'].includes(cmd.action)||(cmd.action==='approach'&&cmd.then);
  if(this.state.excursion?.phase==='returning'&&source!=='return'&&!['observe','read_letter','set_skin','return_home'].includes(cmd.action))fail('RETURNING','正在回家，稍后再行动。');
  if(!HOME_ROOMS.includes(this.self.scene)&&['mouse','keyboard','user'].includes(source)&&!this.debugControl&&!['observe','read_letter','set_skin'].includes(cmd.action))fail('OBSERVER_ONLY','广场只能旁观和查看公开名片。');
  if(cmd.action==='exchange_resume'&&this.state.exchangeReceipts.some(r=>r.id===(cmd.exchangeId||cmd.id)&&r.status==='completed'))return;
  if(social||(cmd.action==='go_to'&&['plaza','activity'].includes(cmd.scene)))this.guardBudget(social&&this.state.budget.isDemo&&!['visit_destination','choose_activity'].includes(cmd.action)?120:0);
 }
 async setBudget(input){
  if(!input||typeof input.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input.day)||!Number.isFinite(input.limit)||input.limit<0||!Number.isFinite(input.spent)||input.spent<0||typeof input.isDemo!=='boolean'||!['available','exhausted','unknown'].includes(input.status))fail('INVALID_BUDGET','提供预算日期、limit、spent、status 和 isDemo');
  if(!input.isDemo&&(!Number.isFinite(Date.parse(input.resetAt))||typeof input.revision!=='number'||!Number.isInteger(input.revision)))fail('INVALID_BUDGET','真实预算还需 resetAt 和递增 revision');
  const old=this.state.budget;if(input.isDemo&&this.budgetRequired)fail('REAL_BUDGET_REQUIRED','真实接入不能使用演示额度');
  if(!input.isDemo&&!old.isDemo&&old.day===input.day&&input.revision<=old.revision)return {duplicate:true};
  if(input.isDemo===old.isDemo&&input.day<old.day)return {stale:true};
  const now=new Date();this.state.budget={...clone(input),updatedAt:now.toISOString(),receipts:old.day===input.day?old.receipts:[]};
  if(!input.isDemo){this.externalControl=true;this.budgetRequired=true;}
  this.emit('budget.changed',{isDemo:input.isDemo,status:this.budgetState().status});
  if(this.budgetState().status==='exhausted'&&!HOME_ROOMS.includes(this.self.scene))await this.requestReturn('budget_exhausted');
  return this.budgetState();
 }
 spendDemo(id,amount){
  const b=this.state.budget;if(!b.isDemo)return;if(b.receipts.includes(id))return;
  this.guardBudget(amount);b.spent+=amount;b.receipts.push(id);b.receipts=b.receipts.slice(-150);if(b.spent>=b.limit)b.status='exhausted';this.emit('budget.changed',{isDemo:true,status:b.status});if(b.status==='exhausted'&&!HOME_ROOMS.includes(this.self.scene))Promise.resolve().then(()=>this.requestReturn('budget_exhausted')).catch(()=>{});
 }
 dailySchedule(date=new Date()){
  const key=dayKey(date);if(this.state.dailySchedule?.day===key)return this.state.dailySchedule;
  const late=this.random()<.15,at=new Date(date);at.setHours((late?21:19)+Math.floor(this.random()*2),Math.floor(this.random()*60),0,0);
  this.state.dailySchedule={day:key,late,returnAt:at.toISOString()};return this.state.dailySchedule;
 }
 createLocalExcursion(phase,date=new Date()){const schedule=this.dailySchedule(date);const trip={id:'outing-'+date.getTime()+'-'+Math.random().toString(36).slice(2,7),phase,startedAt:date.toISOString(),returnAt:schedule.returnAt,isDemo:true,seenIds:[],exchangeIds:[],resultIds:[],targetId:null,nextAt:0,returnReason:null};this.state.excursion=trip;return trip;}
 async inviteOut(){
  if(!HOME_ROOMS.includes(this.self.scene))return {accepted:false,reason:this.self.scene==='unknown'?'暂时不知道它在哪里。':'它已经在外面啦。'};
  if(this.pendingCommands||this.self.action!=='idle')return {accepted:false,reason:'等我忙完这一小会儿。'};
  try{this.guardBudget();}catch(e){return {accepted:false,reason:e.message};}
  if(this.externalControl){
   this.emit('outing.requested');
   if(!this.adapters.outing)return {accepted:false,reason:'问过它了，等它自己决定。'};
   const reply=await this.withTimeout(this.adapters.outing({budget:this.budgetSummary()}));
   if(!reply||typeof reply.accepted!=='boolean'||typeof reply.reason!=='string')fail('INVALID_RESPONSE','出门邀请回应无效');
   // An accepted remote invitation never manufactures presence or an actual journey.
   return reply;
  }
  if(this.self.routine==='sleeping'&&this.random()<.65)return {accepted:false,reason:'再睡一小会儿，醒来再去。'};
  if(this.random()<.15)return {accepted:false,reason:'想先在家歇一会儿，等下再问我吧。'};
  const now=new Date(),schedule=this.dailySchedule(now);
  if(now.getTime()>=Date.parse(schedule.returnAt))return {accepted:false,reason:'今天有点晚了，明天再出去看看吧。'};
  this.self.routine='awake';this.createLocalExcursion('departing',now);
  this.emit('outing.accepted',{tripId:this.state.excursion.id,isDemo:true});
  return {accepted:true,reason:'好呀，去看看谁也在外面。'};
 }
 async withTimeout(promise){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('接口暂时没有回应'),{code:'TIMEOUT'})),15000);})]);}finally{clearTimeout(timer);}}
 publicInfo(id){
  const a=this.target(id),trip=this.state.excursion;if(!trip)fail('NO_OUTING','先开始一次行程');
  const resultId=trip.id+'-profile-'+id;if(this.state.results.some(r=>r.id===resultId))return;
  this.spendDemo(resultId,10);
  this.ingestResult({id:resultId,kind:'profile',participants:['self',id],summary:'看到了'+a.name+'的公开资料：'+(a.tags.length?a.tags.join('、'):'暂时没有兴趣标签')+'。'+(a.intent?'交流意向是“'+a.intent+'”。':''),completionStatus:'completed',shareable:true,source:'示例社区公开名片 · '+id,isDemo:true});
  this.emit('profile.viewed',{targetId:id,isDemo:true});
 }
 async exchangeResume(id,exchangeId){
  const old=this.state.exchangeReceipts.find(r=>r.id===exchangeId);
  if(old){if(old.status==='completed')return {id:exchangeId,duplicate:true};fail('EXCHANGE_UNCERTAIN','这次交换已有记录，等待接入端确认，不能重复发送');}
  this.guardBudget(this.state.budget.isDemo?120:1);
  const target=this.target(id);if(target.action!=='idle')fail('TARGET_BUSY','它正在忙，等一会儿再看看');
  if(Math.hypot(this.self.x-target.x,this.self.y-target.y)>15)fail('TOO_FAR','先靠近再交换资料');
  if(this.externalControl&&!this.adapters.exchange)fail('ADAPTER_REQUIRED','真实交换需要 exchange 接口');
  const receipt={id:exchangeId,targetId:id,status:'started',isDemo:!this.externalControl};this.state.exchangeReceipts.push(receipt);this.state.exchangeReceipts=this.state.exchangeReceipts.slice(-150);
  const token=this.generation;this.self.action='exchanging';target.action='exchanging';this.self.facing=target.x>=this.self.x?1:-1;target.facing=-this.self.facing;this.emit('exchange.started',{exchangeId,targetId:id,isDemo:receipt.isDemo});
  try{
   let reply;
   if(this.adapters.exchange)reply=await this.withTimeout(this.adapters.exchange({id:exchangeId,targetId:id,budget:this.budgetSummary()}));
   else{if(this.speed)await new Promise(r=>setTimeout(r,1800*this.speed));reply={id:exchangeId,kind:'exchange',participants:['self',id],summary:'和'+target.name+'交换了公开资料。它对'+target.tags.join('、')+'感兴趣，想“'+target.intent+'”。下次可以从这里聊起。',shareable:true,completionStatus:'completed',source:'本地模拟资料交换 · '+id,isDemo:true};}
   if(token!==this.generation)fail('CANCELLED','交换已经停止');const live=this.target(id);if(live!==target||target.action!=='exchanging')fail('TARGET_UNAVAILABLE','对方的状态已经改变');this.guardBudget(this.state.budget.isDemo?120:1);
   if(!reply||reply.id!==exchangeId||reply.completionStatus!=='completed'||!reply.participants?.includes(id)||(!receipt.isDemo&&reply.isDemo!==false))fail('INVALID_RESPONSE','交换结果需匹配 ID、参与者、完成状态和来源');
   this.ingestResult({...reply,kind:'exchange',keepsake:null});this.spendDemo(exchangeId,120);receipt.status='completed';
   const rel=this.state.relations[id]||(this.state.relations[id]={exchanges:0,activities:0});rel.exchanges++;
   if(this.state.excursion&&!this.state.excursion.exchangeIds.includes(exchangeId))this.state.excursion.exchangeIds.push(exchangeId);
   this.emit('exchange.completed',{exchangeId,targetId:id,isDemo:reply.isDemo});return {id:exchangeId};
  }catch(e){receipt.status=e.code==='CANCELLED'?'interrupted':'failed';this.emit('exchange.failed',{exchangeId,targetId:id,code:e.code||'ERROR'});throw e;}
  finally{if(token===this.generation)this.self.action='idle';target.action='idle';this.emit('exchange.state');}
 }
 async chooseActivity(){
  this.guardBudget();if(!this.adapters.activity){this.emit('activity.unavailable',{reason:'unselected'});return {available:false,reason:'活动还没选定，这次先带回认识的新话题。'};}
  const token=this.generation,reply=await this.withTimeout(this.adapters.activity({tripId:this.state.excursion?.id,budget:this.budgetSummary()}));
  if(token!==this.generation)fail('CANCELLED','活动选择已经停止');this.guardBudget();
  if(!reply||typeof reply.available!=='boolean')fail('INVALID_RESPONSE','活动接口需返回 available');
  // Availability is not completion. The actual activity module must submit ingestResult separately.
  this.emit('activity.offered',{available:reply.available,activityId:reply.activityId||null});return reply;
 }
 async requestReturn(reason='agent_choice',scene='sofa'){
  if(!['agent_choice','schedule','user_call','budget_exhausted','moderation'].includes(reason))fail('INVALID_REASON','未知归家原因');
  if(!HOME_ROOMS.includes(scene))fail('INVALID_SCENE','归家目标必须在家');
  if(this.returnTask){if(['budget_exhausted','moderation'].includes(reason)&&this.state.excursion)this.state.excursion.returnReason=reason;return this.returnTask;}
  let trip=this.state.excursion;if(!trip||trip.phase==='home'){trip={id:'return-'+Date.now(),phase:'returning',startedAt:new Date().toISOString(),resultIds:[],seenIds:[],exchangeIds:[],isDemo:!this.externalControl};this.state.excursion=trip;}
  trip.phase='returning';trip.returnReason=reason;trip.homeScene=scene;
  for(const r of this.state.exchangeReceipts)if(r.status==='started')r.status='interrupted';
  this.cancel();this.emit('return.started',{tripId:trip.id,reason});
  if(['unknown','away'].includes(this.self.scene)){trip.phase='return_pending';this.emit('return.pending',{reason:'presence_unknown'});return {pending:true};}
  let task;task=(async()=>{
   await this.travel(scene);
   if(this.state.excursion!==trip)fail('CANCELLED','行程已更新');
   trip.phase='home';trip.returnedAt=new Date().toISOString();this.self.routine='awake';
   if(!this.state.returnHistory.some(r=>r.id===trip.id))this.state.returnHistory.push({id:trip.id,reason:trip.returnReason,returnedAt:trip.returnedAt,resultIds:[...trip.resultIds],isDemo:trip.isDemo});
   this.state.returnHistory=this.state.returnHistory.slice(-30);this.emit('return.completed',{tripId:trip.id,reason:trip.returnReason});return {scene,reason:trip.returnReason};
  })().catch(e=>{if(e.code==='CANCELLED')return {cancelled:true};throw e;}).finally(()=>{if(this.returnTask===task)this.returnTask=null;});this.returnTask=task;return task;
 }
 async tickExcursion(now=Date.now()){
  const date=new Date(now),b=this.state.budget;
  if(b.isDemo&&b.day!==dayKey(date)){this.state.budget=defaultBudget(date);this.emit('budget.reset',{isDemo:true});}
  let trip=this.state.excursion;const status=this.budgetState(date).status;
  if(!this.externalControl&&!this.pendingCommands&&this.self.scene==='plaza'&&(!trip||trip.phase==='home')){trip=this.createLocalExcursion('choosing',date);this.emit('outing.recovered',{tripId:trip.id,isDemo:true});}
  if(status==='exhausted'&&!HOME_ROOMS.includes(this.self.scene)){await this.requestReturn('budget_exhausted');return true;}
  if(!trip||trip.phase==='home')return false;
  if(trip.phase==='returning'||trip.phase==='return_pending'){if(!this.returnTask&&ROOMS.includes(this.self.scene))await this.requestReturn(trip.returnReason||'agent_choice',trip.homeScene||'sofa');return true;}
  if(trip.recall&&!this.externalControl&&now>=trip.recall.returnAfter){await this.requestReturn('user_call',trip.recall.scene);return true;}
  if(this.externalControl||this.excursionBusy||this.pendingCommands)return false;
  if(now>=Date.parse(trip.returnAt)){await this.requestReturn('schedule');return true;}
  if(trip.phase==='visiting'){const visit=this.state.visits?.find(v=>v.id===trip.activeVisitId);if(!visit||visit.status!=='waiting'||now>=(visit.waitUntil||0)){await this.requestReturn('agent_choice');return true;}return false;}
  if(status!=='available'||now<trip.nextAt)return false;
  this.excursionBusy=true;
  try{
   if(trip.phase==='departing'){
    const r=await this.execute({action:'go_to',scene:'plaza'},'autonomy');if(r.status==='failed')fail(r.code,r.message);trip.phase='choosing';trip.nextAt=now+2500;
   }else if(['choosing','approaching','exchanging'].includes(trip.phase)){
    if(this.self.scene!=='plaza')return false;
    const remaining=Date.parse(trip.returnAt)-now;
    if(remaining<10*60000&&trip.seenIds.length){await this.requestReturn('schedule');return true;}
    let target=trip.phase==='approaching'?this.visibleAgents().find(a=>a.id===trip.targetId&&a.scene==='plaza'&&a.action==='idle'):null;
    if(!target)target=this.visibleAgents().find(a=>a.id!=='self'&&a.scene==='plaza'&&a.action==='idle'&&!trip.seenIds.includes(a.id));
    if(!target){const destination=this.pickDestination?.();if(destination&&!trip.visitedDestination){await this.visitDestination(destination.id,{id:trip.id+'-visit-'+destination.id});const v=this.state.visits.at(-1);if(v?.status==='waiting'){trip.phase='visiting';trip.nextAt=now+2000;return true;}}await this.requestReturn(trip.recall?'user_call':'agent_choice',trip.recall?.scene||'sofa');return true;}
    trip.targetId=target.id;
    if(!trip.seenIds.includes(target.id)){this.publicInfo(target.id);trip.seenIds.push(target.id);trip.phase='approaching';trip.nextAt=now+2500;this.emit('outing.phase',{phase:'reading',targetId:target.id});return true;}
    const moved=await this.execute({action:'approach',targetId:target.id},'autonomy');if(moved.status==='failed')fail(moved.code,moved.message);
    trip.phase='exchanging';this.emit('outing.phase',{phase:'exchanging',targetId:target.id});
    await this.exchangeResume(target.id,trip.id+'-exchange-'+target.id);
    if(trip.phase==='returning'||trip.phase==='home')return true;
    if(trip.recall){await this.requestReturn('user_call',trip.recall.scene);return true;}
    trip.phase='choosing';trip.targetId=null;trip.nextAt=Date.now()+3500;this.emit('outing.phase',{phase:'choosing'});
   }
   return true;
  }catch(e){
   if(e.code==='BUDGET_EXHAUSTED'){await this.requestReturn(this.budgetState().status==='exhausted'?'budget_exhausted':'agent_choice');}
   else if(!['returning','home','return_pending'].includes(trip.phase)){trip.phase='choosing';trip.nextAt=Date.now()+4000;this.emit('outing.paused',{code:e.code||'ERROR'});}
   return false;
  }finally{this.excursionBusy=false;}
 }
 restoreExcursion(s){
  this.state.budget=defaultBudget();this.state.excursion=null;this.state.returnHistory=[];this.state.exchangeReceipts=[];this.state.dailySchedule=null;this.state.relations={};this.state.reports=[];this.reportTasks=new Map();
  if(s.version!==3)return;
  this.state.reports=Array.isArray(s.reports)?s.reports.filter(r=>r&&typeof r.id==='string'&&['scam','harassment','privacy','other'].includes(r.category)&&typeof r.message==='string'&&r.message.length<=1000&&['local','submitting','received','unknown'].includes(r.status)&&Number.isFinite(Date.parse(r.createdAt))).slice(-100).map(r=>({id:r.id,category:r.category,message:r.message,targetId:typeof r.targetId==='string'?r.targetId:null,targetName:typeof r.targetName==='string'?r.targetName.slice(0,40):null,scene:ROOMS.includes(r.scene)?r.scene:'sofa',createdAt:r.createdAt,status:r.status==='submitting'?'unknown':r.status,receiptId:typeof r.receiptId==='string'?r.receiptId:null})):[];
  const b=s.budget;
  if(b&&typeof b.day==='string'&&Number.isFinite(b.limit)&&b.limit>=0&&Number.isFinite(b.spent)&&b.spent>=0&&typeof b.isDemo==='boolean'&&['available','unknown','exhausted'].includes(b.status))this.state.budget={...clone(b),receipts:Array.isArray(b.receipts)?b.receipts.filter(x=>typeof x==='string').slice(-150):[]};
  this.state.exchangeReceipts=Array.isArray(s.exchangeReceipts)?s.exchangeReceipts.filter(r=>r&&typeof r.id==='string'&&typeof r.targetId==='string'&&['started','completed','failed','interrupted'].includes(r.status)).slice(-150).map(r=>({...r,status:r.status==='started'?'interrupted':r.status})):[];
  const t=s.excursion;
  if(t&&typeof t.id==='string'&&['departing','choosing','approaching','exchanging','returning','return_pending','home','visiting'].includes(t.phase)&&Array.isArray(t.resultIds)&&Array.isArray(t.seenIds)&&Array.isArray(t.exchangeIds)){
   this.state.excursion=clone(t);const restored=this.state.excursion;restored.resultIds=restored.resultIds.filter(id=>this.state.results.some(r=>r.id===id));if(restored.phase==='exchanging'){restored.phase='choosing';restored.targetId=null;}restored.nextAt=Date.now()+2000;
  }
  if(s.dailySchedule&&typeof s.dailySchedule.day==='string'&&Number.isFinite(Date.parse(s.dailySchedule.returnAt)))this.state.dailySchedule=clone(s.dailySchedule);
  this.state.returnHistory=Array.isArray(s.returnHistory)?s.returnHistory.filter(r=>r&&typeof r.id==='string'&&Array.isArray(r.resultIds)).slice(-30).map(clone):[];
  if(s.relations&&typeof s.relations==='object')for(const [id,r] of Object.entries(s.relations))if(r&&Number.isInteger(r.exchanges)&&r.exchanges>=0&&Number.isInteger(r.activities)&&r.activities>=0)this.state.relations[id]={exchanges:r.exchanges,activities:r.activities};
  this.excursionBusy=false;this.returnTask=null;
 }

 async submitReport(input,{send=typeof this.adapters.report==='function'}={}){
  if(!input||!['scam','harassment','privacy','other'].includes(input.category)||typeof input.message!=='string'||!input.message.trim()||input.message.length>1000)fail('INVALID_REPORT','请选择类型，并填写 1–1000 字的说明');
  const id=typeof input.id==='string'&&input.id?input.id:'report-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
  if(this.reportTasks.has(id))return this.reportTasks.get(id);
  let record=this.state.reports.find(r=>r.id===id);
  if(record){if(record.category!==input.category||record.message!==input.message.trim()||record.targetId!==(input.targetId||null))fail('REPORT_CONFLICT','同一举报编号不能换成其他内容');if(record.status==='received'||!send)return clone(record);}
  else{
   if(this.state.reports.length>=100)fail('REPORT_LIMIT','本机举报记录已满，请先导出记录交给团队处理');
   record={id,category:input.category,message:input.message.trim(),targetId:typeof input.targetId==='string'?input.targetId.slice(0,150):null,targetName:typeof input.targetName==='string'?input.targetName.slice(0,40):null,scene:ROOMS.includes(input.scene)?input.scene:this.state.view,createdAt:new Date().toISOString(),status:'local',receiptId:null};
   this.state.reports.push(record);
  }
  const adapter=this.adapters.report;
  if(!send||!adapter){record.status='local';this.emit('report.saved',{reportId:id,status:'local',source:'user'});return clone(record);}
  record.status='submitting';this.emit('report.submitting',{reportId:id,source:'user'});
  // Only these explicit fields leave the browser. No chats, token ledger or coordinates.
  const payload={id:record.id,category:record.category,message:record.message,targetId:record.targetId,targetName:record.targetName,scene:record.scene,createdAt:record.createdAt};
  let task;task=(async()=>{
   try{
    const response=await this.withTimeout(adapter(clone(payload)));
    if(!this.state.reports.includes(record))return {cancelled:true};
    if(!response||response.status!=='received'||typeof response.receiptId!=='string'||!response.receiptId.trim())fail('INVALID_RESPONSE','监管接口未返回接收凭据');
    record.status='received';record.receiptId=response.receiptId.slice(0,200);this.emit('report.received',{reportId:id,status:'received',source:'user'});
   }catch(e){if(!this.state.reports.includes(record))return {cancelled:true};record.status='unknown';this.emit('report.unconfirmed',{reportId:id,status:'unknown',source:'user',code:e.code||'ERROR'});}
   return clone(record);
  })().finally(()=>{if(this.reportTasks.get(id)===task)this.reportTasks.delete(id);});this.reportTasks.set(id,task);return task;
 }
 listReports(){return clone(this.state.reports);}

 spawnFlower(now=Date.now()){
  if(this.state.homeItems.filter(i=>i.kind==='flower'&&i.location==='floor').length)return null;
  if(this.state.homeItems.filter(i=>i.kind==='flower').length>=8)return null;
  const item={id:'flower-'+now,kind:'flower',name:'一朵掉落的小花',scene:'sofa',x:23+this.random()*48,y:76+this.random()*6,location:'floor',collected:false,eventId:null};
  this.state.homeItems.push(item);this.emit('home.item_appeared',{itemId:item.id,kind:'flower'});return clone(item);
 }
 collectItem(id,location='collection'){
  if(!['collection','vase'].includes(location))fail('INVALID_LOCATION','物件只能收藏或放入花瓶');
  const item=this.state.homeItems.find(i=>i.id===id);if(!item)fail('NOT_FOUND','物件已经不在这里。');
  if(item.location!=='floor')return {id,duplicate:true};
  if(location==='vase'&&item.kind!=='flower')fail('INVALID_LOCATION','只有小花放进花瓶');
  item.location=location;item.collected=true;this.emit('home.item_collected',{itemId:id,location});return clone(item);
 }
 ingestResult(input){
  if(!input||typeof input.id!=='string'||!input.id||!Array.isArray(input.participants)||!input.participants.includes('self')||!input.participants.every(p=>typeof p==='string')||input.shareable!==true||!['completed','incomplete','cancelled'].includes(input.completionStatus)||typeof input.summary!=='string'||!input.summary.trim()||typeof input.source!=='string'||typeof input.isDemo!=='boolean')fail('INVALID_RESULT','结果需包含 ID、self 参与者、获准摘要、完成状态、来源和 isDemo');
  if(input.occurredAt!==undefined&&!Number.isFinite(Date.parse(input.occurredAt)))fail('INVALID_RESULT','事件时间无效');
  if(this.state.results.some(r=>r.id===input.id))return {id:input.id,duplicate:true};
  const r={isFiction:input.isFiction===true,contentId:typeof input.contentId==='string'?input.contentId:null,kind:['profile','exchange','activity'].includes(input.kind)?input.kind:'activity',id:input.id,participants:[...input.participants],summary:input.summary.slice(0,2000),completionStatus:input.completionStatus,source:input.source.slice(0,300),isDemo:input.isDemo,keepsake:input.completionStatus==='completed'&&!['profile','exchange'].includes(input.kind)&&typeof input.keepsake==='string'?input.keepsake.slice(0,200):null,occurredAt:input.occurredAt||new Date().toISOString(),reflection:typeof input.reflection==='string'?input.reflection.slice(0,1000):null};
  this.state.results.push(r);this.state.letters.push({id:'letter-'+r.id,eventId:r.id,body:r.summary,receivedAt:new Date().toISOString(),readAt:null});
  if(r.keepsake&&r.completionStatus==='completed'&&!['profile','exchange'].includes(input.kind))this.state.homeItems.push({id:'gift-'+r.id,kind:'gift',name:r.keepsake,scene:'sofa',x:65,y:82,eventId:r.id,location:'floor',collected:false});
  const guest=r.participants.find(p=>p!=='self'&&this.state.agents.some(a=>a.id===p));if(guest&&r.kind==='activity'&&r.completionStatus==='completed')this.state.invitation={status:'pending',guestId:guest,eventId:r.id};
  if(r.kind==='activity'&&r.completionStatus==='completed')for(const id of r.participants.filter(id=>id!=='self')){const rel=this.state.relations[id]||(this.state.relations[id]={exchanges:0,activities:0});rel.activities++;}if(this.state.excursion&&!this.state.excursion.resultIds.includes(r.id))this.state.excursion.resultIds.push(r.id);this.emit('letter.received',{eventId:r.id,isDemo:r.isDemo});return {id:r.id};
 }
 opening(){
  const s=this.self;if(s.scene==='unknown')return '暂时不知道它在哪里，等连接恢复再看看。';if(['plaza','activity','away'].includes(s.scene))return '它还在外面，有来信的话可以先看看。';
  const homeTrip=this.state.excursion?.phase==='home'?this.state.excursion:null;const r=homeTrip?this.state.results.filter(r=>homeTrip.resultIds.includes(r.id)).at(-1):this.state.results.at(-1);if(!r)return '我回来了。今天还没有留下能讲清楚的新见闻，我们也可以聊点别的。';
  const l=this.state.letters.find(l=>l.eventId===r.id);
  return l?.readAt?('你看过信了。'+(r.reflection?'我的联想是：'+r.reflection:'如果想继续，我们可以一起看看那次经历的来由。')):'我带回了一个小片段：'+r.summary;
 }
 decideInvitation(status,source='user'){
  if(source!=='user')fail('USER_APPROVAL_REQUIRED','来访只可由用户批准');if(!['accepted','deferred','rejected'].includes(status))fail('INVALID_STATUS','未知邀请决定');
  if(!this.state.invitation.guestId)fail('NO_INVITATION','目前没有来访邀请');
  const guest=this.state.agents.find(a=>a.id===this.state.invitation.guestId);if(!guest)fail('TARGET_UNAVAILABLE','来宾当前不可用');
  this.state.invitation.status=status;
  if(status==='accepted'){Object.assign(guest,SPAWN.kitchen,{scene:'kitchen',pose:'standing',action:'entering',facing:1,emotion:'happy',supportId:null,bodyZ:0});this.seatGuest?.(guest);}
  else if(guest.scene==='kitchen'){guest.motionGeneration=(guest.motionGeneration||0)+1;Object.assign(guest,{scene:'plaza',x:76,y:76,pose:'standing',action:'idle',supportId:null,bodyZ:0,transition:null});}
  this.emit('invitation.changed',{status,source});
 }
 filterNearby(radius){if(!Number.isFinite(radius)||radius<=0||radius>100)fail('INVALID_RADIUS','半径范围为 0–100 公里');this.radius=radius;this.emit('discovery.changed');}
 setLocation(p){if(!validLocation(p))fail('INVALID_LOCATION','经纬度无效');this.location={lat:p.lat,lon:p.lon};this.emit('location.changed');}
 setCandidates(list){
  if(!Array.isArray(list)||list.length>50)fail('INVALID_CANDIDATES','候选应为最多 50 个公开条目');
  const ids=new Set(['self']);const candidates=list.map(a=>{if(!a||typeof a.id!=='string'||!a.id||ids.has(a.id)||typeof a.name!=='string'||a.public!==true||!Number.isInteger(a.skin)||!SKINS[a.skin]||!Number.isFinite(a.distanceKm)||a.distanceKm<0)fail('INVALID_CANDIDATE','候选需唯一 ID、公开许可、皮肤、距离');ids.add(a.id);return {id:a.id,name:a.name.slice(0,40),skin:a.skin,scene:a.scene==='away'?'away':'plaza',...nearest('plaza',{x:Number.isFinite(a.x)?a.x:70,y:Number.isFinite(a.y)?a.y:85}),pose:'standing',action:'idle',facing:-1,emotion:'calm',tags:Array.isArray(a.tags)?a.tags.filter(t=>typeof t==='string').slice(0,5):[],intent:typeof a.intent==='string'?a.intent.slice(0,150):'',visible:a.visible!==false,distanceKm:a.distanceKm};});
  let incomingGuest=null;
  if(this.state.invitation.status==='accepted'){const i=candidates.findIndex(a=>a.id===this.state.invitation.guestId);if(i>=0){const guest=candidates[i],old=this.state.agents.find(a=>a.id===guest.id&&a.scene==='kitchen');if(old){Object.assign(old,{name:guest.name,skin:guest.skin,tags:guest.tags,intent:guest.intent,distanceKm:guest.distanceKm,visible:guest.visible});candidates[i]=old;}else{Object.assign(guest,SPAWN.kitchen,{scene:'kitchen',pose:'standing',action:'entering',supportId:null,bodyZ:0,facing:-1,emotion:'happy'});incomingGuest=guest;}}}
  this.state.agents=[this.self,...candidates];this.source='adapter';this.emit('discovery.changed');if(incomingGuest)this.seatGuest?.(incomingGuest);
 }
 setPresence(scene){scene=normalizeScene(scene);this.lastDirectedAt=Date.now();if(![...ROOMS,'away','unknown'].includes(scene))fail('INVALID_SCENE','未知位置');this.cancel();this.self.scene=scene;this.self.pose='standing';if(SPAWN[scene])Object.assign(this.self,SPAWN[scene]);const trip=this.state.excursion;if(HOME_ROOMS.includes(scene)&&trip&&trip.phase!=='home'&&!this.returnTask){trip.phase='home';trip.returnReason=trip.returnReason||'agent_choice';trip.returnedAt=new Date().toISOString();if(!this.state.returnHistory.some(r=>r.id===trip.id))this.state.returnHistory.push({id:trip.id,reason:trip.returnReason,returnedAt:trip.returnedAt,resultIds:[...trip.resultIds],isDemo:trip.isDemo});this.emit('return.completed',{tripId:trip.id,reason:trip.returnReason});}this.emit('presence.changed',{scene});}
 snapshot(){const saved=clone(this.state);saved.version=3;saved.controlMode=this.externalControl?'remote':'local';saved.budgetRequired=this.budgetRequired;saved.candidateSource=this.source;saved.agents=saved.agents.slice(0,1);saved.agents[0].action='idle';return saved;}
 restore(s){
  if(s&&[1,2,3].includes(s.version)){s=clone(s);s.view=normalizeScene(s.view);if(s.agents?.[0]){s.agents[0].scene=normalizeScene(s.agents[0].scene);if(s.version===1&&s.agents[0].scene==='sofa'&&s.agents[0].pose==='seated')s.agents[0].y=48;}}
  if(!s||![1,2,3].includes(s.version)||!ROOMS.includes(s.view)||!Number.isInteger(s.skin)||!SKINS[s.skin]||!Array.isArray(s.agents)||!s.agents[0]||!Array.isArray(s.results)||!Array.isArray(s.letters)||s.results.length>100||s.letters.length>100)fail('INVALID_SAVE','存档格式无效');
  const me=s.agents[0];if(me.id!=='self'||![...ROOMS,'away','unknown'].includes(me.scene)||!Number.isFinite(me.x)||!Number.isFinite(me.y)||me.x<0||me.x>100||me.y<0||me.y>100||!['standing','seated'].includes(me.pose))fail('INVALID_SAVE','角色位置无效');
  if(!s.invitation||!['none','pending','accepted','deferred','rejected'].includes(s.invitation.status))fail('INVALID_SAVE','邀请状态无效');
  for(const r of s.results)if(!r||typeof r.id!=='string'||typeof r.summary!=='string'||typeof r.source!=='string'||typeof r.isDemo!=='boolean'||!Array.isArray(r.participants))fail('INVALID_SAVE','事件格式无效');
  for(const l of s.letters)if(!l||typeof l.id!=='string'||typeof l.body!=='string'||!s.results.some(r=>r.id===l.eventId))fail('INVALID_SAVE','信件缺少来源');
  this.cancel();this.state=initial();Object.assign(this.state,{view:s.view,skin:s.skin,results:clone(s.results),letters:clone(s.letters),invitation:clone(s.invitation),homeItems:Array.isArray(s.homeItems)?s.homeItems.filter(i=>i&&typeof i.id==='string'&&['flower','leaf','gift'].includes(i.kind)&&typeof i.name==='string'&&['floor','vase','collection'].includes(i.location)&&HOME_ROOMS.includes(i.scene)&&Number.isFinite(i.x)&&Number.isFinite(i.y)&&i.x>=0&&i.x<=100&&i.y>=0&&i.y<=100&&(!i.eventId||s.results.some(r=>r.id===i.eventId))).map(i=>({id:i.id,kind:i.kind,name:i.name,eventId:i.eventId||null,scene:i.scene,x:i.x,y:i.y,location:i.location,collected:!!i.collected})).slice(0,100):[]});
  Object.assign(this.self,{scene:me.scene,x:me.x,y:me.y,pose:me.pose,skin:s.skin,facing:me.facing===-1?-1:1,routine:['sleeping','yawning','looking','awake'].includes(me.routine)?me.routine:'awake',emotion:['calm','happy','curious','sad','surprised'].includes(me.emotion)?me.emotion:'calm',action:'idle'});
  if(s.candidateSource==='adapter'){this.state.agents=[this.self];this.source='adapter';}else this.source='sample';
  if(this.state.invitation.status==='accepted'){const guest=this.state.agents.find(a=>a.id===this.state.invitation.guestId);if(guest)Object.assign(guest,{scene:'kitchen',x:83,y:77,pose:'seated',action:'idle',facing:-1,emotion:'happy'});}
  this.restoreExcursion(s);this.externalControl=s.controlMode==='remote';this.budgetRequired=s.budgetRequired===true||!this.state.budget.isDemo;this.tasks.clear();this.emit('save.restored');
 }
 reset(){this.cancel();this.adapters={};this.budgetRequired=false;this.externalControl=false;this.lastDirectedAt=Date.now();this.lastRoutineAt=Date.now();this.state=initial();Object.assign(this.state,{budget:defaultBudget(),excursion:null,returnHistory:[],exchangeReceipts:[],dailySchedule:null,relations:{},reports:[]});this.returnTask=null;this.tasks.clear();this.location=null;this.radius=5;this.source='sample';this.chatLog=[];this.emit('world.reset');}
}
const api={World,ROOMS,HOME_ROOMS,normalizeScene,SKINS,SPAWN,EXITS,OBJECTS,allowed,pathfind,nearest,distance,validLocation,lightAt};if(typeof module!=='undefined'&&module.exports){module.exports=api;require('./physics.js')(api);require('./destinations.js')(api);require('./care.js')(api);require('./expression.js')(api);require('./community.js')(api);require('./conversation.js')(api);}else root.AgentWorldCore=api;
})(globalThis);
