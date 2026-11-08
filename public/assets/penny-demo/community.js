/* Public-presence presentation and trusted moderation decisions. */
(function(root){
'use strict';
function install(C){
 const {World,HOME_ROOMS,ROOMS,pathfind}=C,copy=x=>JSON.parse(JSON.stringify(x));
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code});};
 World.prototype.restriction=function(){return copy(this.state.restriction||{active:false,revision:0});};
 World.prototype.guardRestriction=function(){if(this.state.restriction?.active)fail('HOME_RESTRICTED','暂时只能在家活动，请查看居家限制。');};
 // The trusted bridge supplies decisions; reports and ordinary Agent commands cannot impose/release them.
 World.prototype.applyRestriction=async function(input){
  const old=this.restriction();
  if(!input||typeof input.id!=='string'||!input.id||typeof input.active!=='boolean'||!Number.isInteger(input.revision)||input.revision<1||typeof input.reason!=='string'||!input.reason.trim()||typeof input.source!=='string'||!input.source.trim()||typeof input.isDemo!=='boolean'||(input.until!=null&&!Number.isFinite(Date.parse(input.until))))fail('INVALID_RESTRICTION','居家限制需有效决定、原因、来源与递增版本。');
  if(input.isDemo&&(this.budgetRequired||old.isDemo===false))fail('TRUSTED_RESTRICTION_REQUIRED','真实限制只能由可信监管连接更新。');
  if(input.revision<=old.revision)return {duplicate:true,restriction:old};
  this.state.restriction={id:input.id.slice(0,100),active:input.active,revision:input.revision,reason:input.reason.slice(0,1000),source:input.source.slice(0,300),isDemo:input.isDemo,until:input.until||null,updatedAt:new Date().toISOString(),reasonVariants:{}};
  for(const lang of ['en','zh'])if(typeof input.reasonVariants?.[lang]==='string')this.state.restriction.reasonVariants[lang]=input.reasonVariants[lang].slice(0,1000);
  if(input.active){this.cancel();for(const receipt of this.state.exchangeReceipts)if(receipt.status==='started')receipt.status='interrupted';for(const visit of this.state.visits||[])if(['en_route','reading','sample_replay','waiting'].includes(visit.status))visit.status='incomplete';}
  this.emit('restriction.changed',{active:input.active,isDemo:input.isDemo,revision:input.revision});
  if(input.active&&!HOME_ROOMS.includes(this.self.scene))return this.requestReturn('moderation');
  return this.restriction();
 };
 for(const name of ['exchangeResume','chooseActivity','visitDestination']){const fn=World.prototype[name];World.prototype[name]=async function(...args){this.guardRestriction();return fn.apply(this,args);};}
 const approach=World.prototype.approach;World.prototype.approach=async function(...args){if(!HOME_ROOMS.includes(this.self.scene))this.guardRestriction();return approach.apply(this,args);};
 const chat=World.prototype.chat;World.prototype.chat=async function(...args){if(!HOME_ROOMS.includes(this.self.scene))this.guardRestriction();return chat.apply(this,args);};
 const travel=World.prototype.travel;World.prototype.travel=async function(scene){if(!HOME_ROOMS.includes(C.normalizeScene(scene)))this.guardRestriction();return travel.call(this,scene);};
 const invite=World.prototype.inviteOut;World.prototype.inviteOut=function(){if(this.state.restriction?.active)return Promise.resolve({accepted:false,reason:'暂时只能在家活动，请查看居家限制。'});return invite.call(this);};
 const guard=World.prototype.guardCommand;World.prototype.guardCommand=function(cmd,source){if(this.state.restriction?.active&&((['exchange_resume','choose_activity','visit_destination'].includes(cmd.action)||(['approach','chat'].includes(cmd.action)&&!HOME_ROOMS.includes(this.self.scene)))||(cmd.action==='go_to'&&!HOME_ROOMS.includes(cmd.scene))||(['move_to','interact'].includes(cmd.action)&&!HOME_ROOMS.includes(this.self.scene))))this.guardRestriction();return guard.call(this,cmd,source);};
 const presence=World.prototype.setPresence;World.prototype.setPresence=function(scene){const result=presence.call(this,scene);if(this.state.restriction?.active&&!HOME_ROOMS.includes(this.self.scene)&&!['away','unknown'].includes(this.self.scene))Promise.resolve().then(()=>this.requestReturn('moderation')).catch(()=>{});return result;};
 const tick=World.prototype.tickExcursion;World.prototype.tickExcursion=async function(now){if(this.state.restriction?.active){if(!HOME_ROOMS.includes(this.self.scene)&&!['away','unknown'].includes(this.self.scene))await this.requestReturn('moderation');return false;}return tick.call(this,now);};
 const ingest=World.prototype.ingestResult;World.prototype.ingestResult=function(input){if(this.state.restriction?.active&&!this.state.results.some(r=>r.id===input?.id))this.guardRestriction();return ingest.call(this,input);};
 const observe=World.prototype.observe;World.prototype.observe=function(){return {...observe.call(this),restriction:this.restriction()};};
 const restore=World.prototype.restore;World.prototype.restore=function(s){restore.call(this,s);const r=s.restriction;this.state.restriction=r&&typeof r.active==='boolean'&&Number.isInteger(r.revision)&&typeof r.id==='string'&&typeof r.reason==='string'&&typeof r.source==='string'&&typeof r.isDemo==='boolean'?{id:r.id.slice(0,100),active:r.active,revision:r.revision,reason:r.reason.slice(0,1000),source:r.source.slice(0,300),isDemo:r.isDemo,until:r.until&&Number.isFinite(Date.parse(r.until))?r.until:null,updatedAt:r.updatedAt,reasonVariants:Object.fromEntries(['en','zh'].filter(k=>typeof r.reasonVariants?.[k]==='string').map(k=>[k,r.reasonVariants[k].slice(0,1000)]))}:{active:false,revision:0};this.peerRoutes=new Map();this.emit('community.restored');};
 // Discovery data may describe other homes, but never place those agents in this user's home.
 const candidates=World.prototype.setCandidates;World.prototype.setCandidates=function(list){
  const before=new Map(this.state.agents.map(a=>[a.id,copy(a)]));const now=Date.now();
  if(!Array.isArray(list))return candidates.call(this,list);
  for(const a of list)if((a.updatedAt!=null&&!Number.isFinite(Date.parse(a.updatedAt)))||(a.expiresAt!=null&&!Number.isFinite(Date.parse(a.expiresAt))))fail('INVALID_CANDIDATE','公开位置时间无效。');
  candidates.call(this,list);this.peerRoutes=new Map();
  for(const data of list){const a=this.state.agents.find(a=>a.id===data.id);if(!a||a.scene==='kitchen')continue;
   const scene=data.scene===undefined?'plaza':data.scene;
   a.scene=['plaza','library','outdoors','workshop'].includes(scene)?scene:'away';a.publicPresence=scene;
   if(ROOMS.includes(a.scene))Object.assign(a,C.nearest(a.scene,{x:Number.isFinite(data.x)?data.x:70,y:Number.isFinite(data.y)?data.y:85}));
   a.updatedAt=data.updatedAt||new Date(now).toISOString();a.expiresAt=data.expiresAt||new Date(Date.parse(a.updatedAt)+60000).toISOString();
   a.action=['idle','walking','chatting','exchanging','reading','replaying'].includes(data.action)?data.action:'idle';a.routine='awake';a.motionStep=0;
   if(Number.isFinite(data.facing))a.facing=data.facing<0?-1:1;
   const old=before.get(a.id);if(a.scene==='plaza'&&old?.scene==='plaza'&&a.action==='walking'){
    const route=pathfind('plaza',old,a);if(route){a.x=old.x;a.y=old.y;this.peerRoutes.set(a.id,{route:route.slice(1),remote:true});}
   }
  }
  this.emit('peers.updated',{count:list.length});
 };
 const reset=World.prototype.reset;World.prototype.reset=function(){reset.call(this);this.peerRoutes=new Map();this.lastPeerFrame=0;this.lastPeerVisibleKey=null;};
 const visible=World.prototype.visibleAgents;World.prototype.visibleAgents=function(){const now=Date.now();return visible.call(this).filter(a=>a.id==='self'||(a.scene!=='away'&&(!a.expiresAt||Date.parse(a.expiresAt)>now)));};
 World.prototype.tickPeers=function(now=Date.now()){
  this.peerRoutes=this.peerRoutes||new Map();if(now-(this.lastPeerFrame||0)<160)return false;this.lastPeerFrame=now;
  const local=this.source==='sample',peers=this.visibleAgents().filter(a=>a.id!=='self'&&a.scene==='plaza');const visibleKey=peers.map(a=>a.id).join(',');let changed=visibleKey!==this.lastPeerVisibleKey;this.lastPeerVisibleKey=visibleKey;
  for(const a of peers){
   const locked=['chatting','exchanging'].includes(a.action)&&!a.ambientUntil||this.state.excursion?.targetId===a.id&&this.state.excursion.phase!=='home';if(locked){this.peerRoutes.delete(a.id);continue;}
   if(a.ambientUntil){if(now<a.ambientUntil)continue;a.ambientUntil=null;a.action='idle';a.nextAmbientAt=now+3000;changed=true;}
   let plan=this.peerRoutes.get(a.id);
   if(!plan&&local&&a.action==='idle'&&now>=(a.nextAmbientAt||0)){
    const friend=peers.find(p=>p.id!==a.id&&p.action==='idle'&&!p.ambientUntil&&p.id!==this.state.excursion?.targetId);
    const near=friend&&Math.hypot(friend.x-a.x,friend.y-a.y)<14;
    if(near){for(const [x,y] of [[a,friend],[friend,a]]){x.action='chatting';x.facing=y.x>=x.x?1:-1;x.ambientUntil=now+2200;}changed=true;continue;}
    const stops=[{x:34,y:78},{x:76,y:54},{x:22,y:62},{x:64,y:84}];const target=friend?{x:friend.x+(friend.x>50?-10:10),y:friend.y}:stops[Math.floor(this.random()*stops.length)];
    const route=pathfind('plaza',a,target);a.nextAmbientAt=now+5000+Math.floor(this.random()*5000);if(route?.length>1){plan={route:route.slice(1),remote:false};this.peerRoutes.set(a.id,plan);a.action='walking';}
   }
   if(plan){if(!local&&!plan.remote){this.peerRoutes.delete(a.id);continue;}const p=plan.route.shift();if(p){a.facing=p.x<a.x?-1:p.x>a.x?1:a.facing;a.x=p.x;a.y=p.y;a.motionStep=(a.motionStep||0)+1;changed=true;}if(!plan.route.length){this.peerRoutes.delete(a.id);a.action='idle';a.motionStep=0;a.nextAmbientAt=now+4000;}}
  }
  if(changed)this.emit('motion.frame',{scope:'peers',isDemo:local});return changed;
 };
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(root.AgentWorldCore);
})(globalThis);
