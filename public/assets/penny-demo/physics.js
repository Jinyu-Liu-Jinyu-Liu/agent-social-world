/* Shared 2D support surfaces. The world stores ground coordinates; rendering projects height. */
(function(root){
'use strict';
function install(C){
 const {World,nearest,pathfind}=C;
 const SEATS={
  'chair-left':{id:'chair-left',scene:'kitchen',objectId:'tea',approach:{x:12,y:94},exit:{x:12,y:96},floor:{x:22,y:94},contact:{x:22,y:77.3},facing:1,front:'polygon(13% 79%,31% 79%,31% 83%,13% 83%)'},
  'chair-right':{id:'chair-right',scene:'kitchen',objectId:'chair-right',approach:{x:94,y:94},exit:{x:94,y:96},floor:{x:84,y:94},contact:{x:84,y:77.3},facing:-1,front:'polygon(74% 79%,94% 79%,94% 83%,74% 83%)'},
  'sofa-main':{id:'sofa-main',scene:'sofa',objectId:'sofa',approach:{x:32,y:64},exit:{x:30,y:66},floor:{x:44,y:57},contact:{x:44,y:42.5},facing:1,front:'polygon(35% 45%,67% 45%,67% 49%,35% 49%)'},
  'bench-left':{id:'bench-left',scene:'plaza',objectId:'bench',approach:{x:34,y:50},exit:{x:36,y:52},floor:{x:23,y:50},contact:{x:23,y:37.8},facing:1,front:'polygon(10% 40%,33% 40%,33% 43%,10% 43%)'}
 };
 const SKIN_ANCHORS=Array.from({length:9},()=>({ground:{x:64,y:91},seated:{x:64,y:91}}));
 const copy=x=>JSON.parse(JSON.stringify(x)),error=(code,message)=>{throw Object.assign(new Error(message),{code});};
 const seatFor=(scene,id)=>Object.values(SEATS).find(s=>s.scene===scene&&(s.id===id||s.objectId===id));
 const duration=a=>a.skin>=6?520:a.skin<3?650:480;
 function renderPose(a){return {x:a.x,y:a.y-(a.bodyZ||0),groundX:a.x,groundY:a.y,anchor:SKIN_ANCHORS[a.skin]?.[a.supportId||a.transition?.phase==='settling'?'seated':'ground']||SKIN_ANCHORS[0].ground,airborne:!!a.transition||['flying','taking-off','landing'].includes(a.action)};}
 World.prototype.ensurePhysics=function(){
  this.bodyTasks=this.bodyTasks||new Map();this.seatClaims=this.seatClaims||new Map();
  for(const a of this.state.agents){
   if(a.transition)continue;
   let seat=SEATS[a.supportId];
   if(!seat&&a.pose==='seated')seat=Object.values(SEATS).filter(s=>s.scene===a.scene).sort((s,t)=>Math.hypot(a.x-s.contact.x,a.y-s.contact.y)-Math.hypot(a.x-t.contact.x,a.y-t.contact.y))[0];
   if(seat&&seat.scene===a.scene&&(!a.supportId?Math.hypot(a.x-seat.contact.x,a.y-seat.contact.y)<25:true)){
    const occupied=this.state.agents.some(b=>b!==a&&b.supportId===seat.id);
    if(!occupied){Object.assign(a,seat.floor,{supportId:seat.id,bodyZ:seat.floor.y-seat.contact.y,pose:'seated',facing:seat.facing});continue;}
   }
   a.supportId=null;a.bodyZ=0;a.pose='standing';if(!C.allowed(a.scene,a.x,a.y)&&C.ROOMS.includes(a.scene))Object.assign(a,nearest(a.scene,a));
  }
 };
 World.prototype.seatForObject=(scene,id)=>seatFor(scene,id==='chair-left'?'tea':id);
 World.prototype.waitBody=async function(a=this.self){const task=this.bodyTasks?.get(a.id);if(task)await task;};
 World.prototype.transitionSupport=async function(a,seat,boarding){
  this.bodyTasks=this.bodyTasks||new Map();if(this.bodyTasks.has(a.id))await this.bodyTasks.get(a.id);
  const start={x:a.x,y:a.y,z:a.bodyZ||0},end=boarding?{...seat.floor,z:seat.floor.y-seat.contact.y}:{...nearest(seat.scene,seat.exit||seat.approach),z:0};
  const generation=a.id==='self'?this.generation:a.motionGeneration||0;
  let task;task=(async()=>{
   a.routine='awake';a.pose='standing';a.action=boarding?'boarding':'disembarking';
   const direction=end.x>start.x?1:end.x<start.x?-1:seat.facing;a.facing=direction;
   a.transition={seatId:seat.id,boarding,phase:boarding?'aligning':'turning',progress:0,from:{...start},to:{...end}};
   this.emit(boarding?'support.boarding':'support.leaving',{agentId:a.id,supportId:seat.id});
   if(!boarding){this.emit('support.turning',{agentId:a.id,facing:direction});if(this.speed&&!this.reduceMotion)await new Promise(r=>setTimeout(r,140*this.speed));}
   const frames=10;
   for(let i=0;i<=frames;i++){
    if(!this.state.agents.includes(a))error('TARGET_UNAVAILABLE','角色已离开场景');
    const p=i/frames,e=p*p*(3-2*p),arc=a.skin<3?2.5:a.skin<6?5:7;
    a.x=start.x+(end.x-start.x)*e;a.y=start.y+(end.y-start.y)*e;
    a.bodyZ=start.z+(end.z-start.z)*e+Math.sin(Math.PI*p)*arc;
    Object.assign(a.transition,{progress:p,phase:p<.2?'crouching':p<.45?'pushing':p<.8?'airborne':'settling'});a.motionStep=i;
    this.emit('motion.frame');if(this.speed&&!this.reduceMotion)await new Promise(r=>setTimeout(r,duration(a)/frames*this.speed));
   }
   Object.assign(a,{x:end.x,y:end.y,bodyZ:end.z,supportId:boarding?seat.id:null,pose:boarding?'seated':'standing',facing:boarding?seat.facing:direction,action:'idle',motionStep:0,transition:null});
   this.emit(boarding?'support.seated':'support.grounded',{agentId:a.id,supportId:boarding?seat.id:null});
  })().finally(()=>{if(this.bodyTasks.get(a.id)===task)this.bodyTasks.delete(a.id);});this.bodyTasks.set(a.id,task);await task;
  if((a.id==='self'?this.generation:a.motionGeneration||0)!==generation)error('CANCELLED','新动作会在安全落点接续');
 };
 World.prototype.leaveSupport=async function(a=this.self){
  try{await this.waitBody(a);}catch(e){if(e.code!=='CANCELLED')throw e;}
  const seat=SEATS[a.supportId];if(seat)await this.transitionSupport(a,seat,false);
 };
 World.prototype.boardSeat=async function(id,a=this.self){
  const seat=SEATS[id];if(!seat||seat.scene!==a.scene)error('INVALID_SEAT','座位不在当前场景');
  if(a.supportId===id&&!a.transition)return {supportId:id,alreadySeated:true};
  this.seatClaims=this.seatClaims||new Map();
  if(this.state.agents.some(b=>b!==a&&(b.supportId===id||b.transition?.boarding&&b.transition.seatId===id))||this.seatClaims.has(id)&&this.seatClaims.get(id).agentId!==a.id)error('SEAT_OCCUPIED','这里已经有伙伴坐着了');
  const claim={agentId:a.id};this.seatClaims.set(id,claim);
  try{
   if(a.id==='self')await this.walk(seat.approach);else await this.walkActor(a,seat.approach);
   await this.transitionSupport(a,seat,true);return {supportId:id};
  }finally{if(this.seatClaims.get(id)===claim)this.seatClaims.delete(id);}
 };
 World.prototype.walkActor=async function(a,to){
  await this.leaveSupport(a);const token=(a.motionGeneration||0)+1;a.motionGeneration=token;
  const route=pathfind(a.scene,a,to);if(!route)error('UNREACHABLE','伙伴没有可用路线');a.action='walking';a.pose='standing';
  for(const p of route){if(!this.state.agents.includes(a)||a.motionGeneration!==token)error('CANCELLED','伙伴路线已停止');a.facing=p.x<a.x?-1:p.x>a.x?1:a.facing;Object.assign(a,p);a.motionStep=(a.motionStep||0)+1;this.emit('motion.frame');if(this.speed)await new Promise(r=>setTimeout(r,85*this.speed));}
  a.action='idle';this.emit('agent.arrived',{agentId:a.id,scene:a.scene,x:a.x,y:a.y});
 };
 World.prototype.seatGuest=function(a){this.boardSeat('chair-right',a).catch(e=>{if(e.code==='SEAT_OCCUPIED')return this.boardSeat('chair-left',a);throw e;}).catch(e=>this.emit('guest.paused',{agentId:a.id,code:e.code||'ERROR'}));};
 const originalSnapshot=World.prototype.snapshot;
 World.prototype.snapshot=function(){
  const saved=originalSnapshot.call(this);saved.version=4;
  const a=saved.agents[0],t=a.transition;
  if(t){const seat=SEATS[t.seatId];if(t.boarding&&t.progress>=.5&&seat)Object.assign(a,seat.floor,{supportId:seat.id,bodyZ:seat.floor.y-seat.contact.y,pose:'seated'});else Object.assign(a,nearest(a.scene,seat?.exit||seat?.approach||a),{supportId:null,bodyZ:0,pose:'standing'});}
  a.transition=null;return saved;
 };
 const originalRestore=World.prototype.restore;
 World.prototype.restore=function(saved){
  const old=copy(saved);if(old?.version===4)old.version=3;
  originalRestore.call(this,old);this.bodyTasks=new Map();this.seatClaims=new Map();
  const seat=SEATS[saved?.agents?.[0]?.supportId];if(seat&&seat.scene===this.self.scene){Object.assign(this.self,seat.floor,{supportId:seat.id,bodyZ:seat.floor.y-seat.contact.y,pose:'seated'});}this.ensurePhysics();this.emit('support.restored');
 };
 const originalPresence=World.prototype.setPresence;
 World.prototype.setPresence=function(scene){if(this.self.transition)error('BODY_BUSY','先等它安全落地，再更新位置');this.self.supportId=null;this.self.bodyZ=0;originalPresence.call(this,scene);};
 const originalReset=World.prototype.reset;
 World.prototype.reset=function(){for(const a of this.state.agents)a.motionGeneration=(a.motionGeneration||0)+1;originalReset.call(this);this.bodyTasks=new Map();this.seatClaims=new Map();this.ensurePhysics();};
 Object.assign(C,{SEATS,SKIN_ANCHORS,seatFor,renderPose});
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(root.AgentWorldCore);
})(globalThis);
