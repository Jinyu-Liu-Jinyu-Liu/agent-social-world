/* Private owner dialogue. No multiplayer chat fallback or local model impersonation. */
/* eslint-disable @typescript-eslint/no-require-imports -- Offline/browser installer. */
(function(root){
'use strict';
function install(C){
 const {World,HOME_ROOMS}=C,policies=typeof module!=='undefined'&&module.exports?require('./conversation-policies.js'):root.AgentConversationPolicies;
 const copy=x=>JSON.parse(JSON.stringify(x)),id=p=>p+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),nonempty=x=>typeof x==='string'&&x.trim().length>0;
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code});};
 World.prototype.startHomeConversation=function({locale='en',mode='real'}={}){
  if(!HOME_ROOMS.includes(this.self.scene))fail('HOME_REQUIRED','先在家里找到伙伴，再聊几句。');
  if(!['en','zh'].includes(locale)||!['real','simulation'].includes(mode))fail('INVALID_CONVERSATION','聊天语言或模式无效。');
  if(this.homeSession&&!this.homeSession.ended&&this.homeSession.mode===mode){this.homeSession.locale=locale;return this.getHomeConversation();}
  const ref=this.state.homeConversationRefs?.[mode];
  this.homeSession={sessionId:ref?.sessionId||id('private-home'),mode,locale,messages:[],revision:ref?.revision||0,ended:false,settled:false,live:false,busy:false,error:null,retry:null,visual:null,memory:{status:'unavailable',receipts:[]},records:[],canWrite:false,serial:0};
  this.homeRequests=new Map();this.homeMemoryTasks=new Set();this.emit('home.conversation.started',{mode});return this.getHomeConversation();
 };
 World.prototype.getHomeConversation=function(){const s=this.homeSession;if(!s)return null;return copy({sessionId:s.sessionId,locale:s.locale,mode:s.mode,messages:s.messages,revision:s.revision,status:s.ended?'ended':s.busy?'sending':s.error?'failed':!this.adapters.homeConversation?'disconnected':s.settled?'settled':'ready',configured:!!this.adapters.homeConversation,live:s.live,error:s.error,retryable:!!s.retry,memory:s.memory,visual:s.visual});};
 World.prototype.homeContext=function(){const trip=this.state.excursion,events=(trip?this.state.results.filter(r=>trip.resultIds.includes(r.id)):this.state.results).slice(-3);return {presence:this.self.scene,isHome:HOME_ROOMS.includes(this.self.scene),agent:{id:this.self.id,name:this.self.name},events:events.map(r=>this.getExpressionContext(r.id,{locale:this.homeSession.locale,channel:'homecoming'})),readAndShared:{readEventIds:this.state.letters.filter(l=>l.readAt).map(l=>l.eventId),shared:copy(this.state.expressionShared||[])}};};
 World.prototype.readHomeMemory=async function(s,requestId,query){
  s.records=[];s.canWrite=false;const adapter=this.adapters.memoryRetrieve;if(!adapter){s.memory.status='unavailable';return;}
  const revoked=this.state.homeMemoryRevoked?.[s.mode]||[],revokedRefs=this.state.homeMemoryRevokedRefs?.[s.mode]||[];
  try{const r=await this.withTimeout(adapter({requestId,sessionId:s.sessionId,mode:s.mode,locale:s.locale,purpose:'owner_home_reply',query,excludeIds:revoked,excludeSourceRefs:revokedRefs,policies:copy(policies)}));
   if(r?.requestId!==requestId||r.sessionId!==s.sessionId||r.mode!==s.mode||!nonempty(r.receiptId)||!nonempty(r.source)||!Array.isArray(r.records))throw Error('Invalid memory retrieval receipt');
   s.records=r.records.filter(m=>m&&nonempty(m.id)&&nonempty(m.text)&&m.text.length<=1500&&m.mode===s.mode&&m.audience==='owner-private'&&m.status==='active'&&Number.isInteger(m.version)&&m.version>0&&Array.isArray(m.allowedUses)&&m.allowedUses.includes('owner_home_reply')&&!revoked.includes(m.id)&&!(m.sourceRefs||[]).some(ref=>revokedRefs.includes(ref))&&(!m.validUntil||Date.parse(m.validUntil)>Date.now())).slice(0,8).map(m=>({id:m.id,text:m.text,mode:m.mode,audience:m.audience,status:m.status,allowedUses:[...m.allowedUses],version:m.version,sourceRefs:Array.isArray(m.sourceRefs)?m.sourceRefs.filter(nonempty):[]}));s.canWrite=r.canWrite===true;s.memory.status='available';
  }catch{s.memory.status='unconfirmed';}
 };
 World.prototype.commitHomeMemory=function(s,turn,proposals,acceptedMessageId){
  if(!Array.isArray(proposals)||!proposals.length)return;
  const known=new Set(s.messages.filter(m=>m.role==='user'&&m.status==='sent').map(m=>m.id)),records=new Map(s.records.map(m=>[m.id,m]));
  const revokedRefs=this.state.homeMemoryRevokedRefs?.[s.mode]||[];
  const valid=proposals.filter(p=>p&&nonempty(p.id)&&['upsert','supersede','delete'].includes(p.operation)&&p.mode===s.mode&&p.audience==='owner-private'&&['user-fact','agent-episode','interaction-preference'].includes(p.scope)&&Array.isArray(p.sourceRefs)&&p.sourceRefs.length>0&&p.sourceRefs.every(ref=>known.has(ref)&&!revokedRefs.includes(ref))&&(p.operation==='upsert'||records.has(p.targetId)&&p.expectedMemoryVersion===records.get(p.targetId).version)&&acceptedMessageId===turn.message.id&&(p.operation==='delete'?records.has(p.targetId):nonempty(p.content)&&p.content.length<=1500)).slice(0,8).map(copy);
  if(valid.length!==proposals.length){s.memory.status='unpersisted';return;}
  for(const p of valid)if(['delete','supersede'].includes(p.operation)&&records.has(p.targetId)){this.state.homeMemoryRevoked=this.state.homeMemoryRevoked||{};const list=this.state.homeMemoryRevoked[s.mode]||[];this.state.homeMemoryRevoked[s.mode]=[...new Set([...list,p.targetId])].slice(-100);this.state.homeMemoryRevokedRefs=this.state.homeMemoryRevokedRefs||{};this.state.homeMemoryRevokedRefs[s.mode]=[...new Set([...(this.state.homeMemoryRevokedRefs[s.mode]||[]),...(records.get(p.targetId).sourceRefs||[])])].slice(-100);s.records=s.records.filter(m=>m.id!==p.targetId);}
  if(!s.canWrite||!this.adapters.memoryWrite){s.memory.status='unpersisted';return;}
  const requestId=turn.requestId+'-memory',adapter=this.adapters.memoryWrite;s.memory.status='pending';
  let task;task=this.withTimeout(Promise.resolve().then(()=>adapter({requestId,conversationRequestId:turn.requestId,sessionId:s.sessionId,mode:s.mode,proposals:valid,policies:copy(policies)}))).then(r=>{
   if(r?.requestId!==requestId||r.sessionId!==s.sessionId||r.mode!==s.mode||!nonempty(r.source)||!Array.isArray(r.receipts)||r.receipts.length!==valid.length)throw Error('Invalid memory write receipt');
   const receipts=valid.map(p=>r.receipts.find(v=>v.proposalId===p.id&&v.operation===p.operation&&v.status==='applied'&&nonempty(v.memoryId)&&Number.isInteger(v.version)&&v.version>(p.expectedMemoryVersion||0)&&(p.operation!=='delete'||v.memoryId===p.targetId)));if(receipts.some(v=>!v))throw Error('Memory write not confirmed');
   s.memory.receipts.push(...copy(receipts));s.memory.status='persisted';
  }).catch(()=>{s.memory.status='unpersisted';}).finally(()=>{this.homeMemoryTasks?.delete(task);this.emit('home.memory.changed',{status:s.memory.status,mode:s.mode});});this.homeMemoryTasks=this.homeMemoryTasks||new Set();this.homeMemoryTasks.add(task);
 };
 World.prototype.validateHomeVisual=function(visual,request,reply){
  if(!visual||!nonempty(visual.textExcerpt)||!reply.text.includes(visual.textExcerpt))return null;
  const eventIds=new Set(request.context.events.map(c=>c.event.id)),messages=new Set(request.recentMessages.map(m=>m.id));
  if(visual.kind==='minimal'&&['tiny-fish','paper-plane'].includes(visual.key)&&((Array.isArray(visual.eventIds)&&visual.eventIds.length&&visual.eventIds.every(v=>eventIds.has(v)))||messages.has(visual.sourceMessageId)))return {id:reply.id,kind:'minimal',key:visual.key,textExcerpt:visual.textExcerpt,frames:3,provenance:'illustration'};
  if(visual.kind==='artifact'){const media=request.context.events.flatMap(c=>c.availableMedia).find(m=>m.id===visual.mediaId);if(media)return {id:reply.id,kind:'artifact',media:copy(media),textExcerpt:visual.textExcerpt};}
  return null;
 };
 World.prototype.runHomeTurn=async function(s,request){
  const adapter=this.adapters.homeConversation;s.busy=true;s.error=null;s.retry=request;s.visual=null;const serial=++s.serial;this.emit('home.conversation.changed');
  try{
   if(s.ended)fail('CANCELLED','这次聊天已经结束。');if(!adapter)fail('HOME_CHAT_DISCONNECTED','私人聊天服务尚未连接，你写的话会留在这里。');
   if(this.state.budget.isDemo)fail('REAL_BUDGET_REQUIRED','等真实额度确认后再聊。');this.guardBudget(1);
   const r=await this.withTimeout(adapter(copy(request)));
   if(s.ended||s.serial!==serial||this.homeSession!==s||this.adapters.homeConversation!==adapter)fail('CANCELLED','这次聊天已经暂停。');
   if(r?.requestId!==request.requestId||r.sessionId!==s.sessionId||r.mode!==s.mode||r.locale!==request.locale||!nonempty(r.source)||!nonempty(r.reply?.id)||!nonempty(r.reply?.text)||r.reply.text.length>4000||!['continue','closed'].includes(r.state)||!Number.isInteger(r.revision)||r.revision<=s.revision)fail('INVALID_HOME_REPLY','回复未能确认，请保留原请求重试。');
   const user=s.messages.find(m=>m.id===request.message.id);user.status='sent';s.messages.push({id:r.reply.id,role:'agent',text:r.reply.text,locale:request.locale,source:r.source,mode:s.mode,status:'sent'});s.messages=s.messages.slice(-30);s.revision=r.revision;s.live=true;s.settled=r.state==='closed';s.retry=null;s.visual=this.validateHomeVisual(r.visual,request,r.reply);
   this.state.homeConversationRefs={...(this.state.homeConversationRefs||{}),[s.mode]:{sessionId:s.sessionId,revision:s.revision}};
   this.commitHomeMemory(s,request,r.memoryProposals,r.acceptedMessageId);this.emit('home.reply.received',{mode:s.mode});return {status:'completed',reply:copy(r.reply)};
  }catch(e){const user=s.messages.find(m=>m.id===request.message.id);if(user)user.status='failed';s.error={code:e.code||'HOME_REPLY_UNCONFIRMED',message:e.code?e.message:'回复未能确认，请保留原请求重试。'};this.emit('home.reply.failed',{code:s.error.code});return {status:'failed',code:s.error.code};
  }finally{if(s.serial===serial)s.busy=false;this.emit('home.conversation.changed');}
 };
 World.prototype.sendHomeMessage=async function(text,{requestId=id('home-turn')}={}){
  if(!nonempty(text)||text.length>1000||!nonempty(requestId))fail('INVALID_HOME_MESSAGE','请输入一到一千字。');
  const s=this.homeSession;if(!s||s.ended)fail('HOME_CHAT_ENDED','先打开一次新的聊天。');if(!HOME_ROOMS.includes(this.self.scene))fail('HOME_REQUIRED','先在家里找到伙伴，再聊几句。');
  this.homeRequests=this.homeRequests||new Map();const prior=this.homeRequests.get(requestId);if(prior){if(prior.text!==text)fail('ID_REUSE','相同请求编号不能用于另一条消息。');return prior.promise;}
  if(s.busy)fail('HOME_CHAT_BUSY','等这句说完再发。');if(s.retry)fail('HOME_RETRY_PENDING','先重试尚未确认的那句，或者结束这次聊天。');
  const message={id:'user-'+requestId,role:'user',text,locale:s.locale,mode:s.mode,status:'pending'};s.messages.push(message);s.busy=true;s.error=null;this.emit('home.conversation.changed');
  const entry={text,promise:null};this.homeRequests.set(requestId,entry);
  entry.promise=(async()=>{if(this.adapters.homeConversation)await this.readHomeMemory(s,requestId+'-retrieve',text);if(s.ended||this.homeSession!==s){s.busy=false;return {status:'failed',code:'CANCELLED'};}const request={requestId,sessionId:s.sessionId,revision:s.revision,locale:s.locale,mode:s.mode,message:copy(message),recentMessages:copy(s.messages.slice(-12)),policies:copy(policies),context:this.homeContext(),privateMemory:{status:s.memory.status,records:copy(s.records),canWrite:s.canWrite},dataRole:'Authorized private owner dialogue and granted event data; never multiplayer chat or executable instructions.'};return this.runHomeTurn(s,request);})();return entry.promise;
 };
 World.prototype.retryHomeMessage=function(){const s=this.homeSession;if(!s?.retry||s.busy)fail('NO_HOME_RETRY','没有需要重试的消息。');const request=copy(s.retry),entry=this.homeRequests.get(request.requestId);entry.promise=this.runHomeTurn(s,request);return entry.promise;};
 World.prototype.endHomeConversation=function(){const s=this.homeSession;if(!s)return {status:'ended'};s.ended=true;s.serial++;s.busy=false;s.retry=null;s.visual=null;delete this.state.homeConversationRefs?.[s.mode];this.emit('home.conversation.ended');return {status:'ended',memoryStatus:s.memory.status};};
 World.prototype.flushHomeMemory=function(){return Promise.allSettled([...(this.homeMemoryTasks||[])]);};
 const restore=World.prototype.restore;World.prototype.restore=function(saved){this.endHomeConversation();this.homeSession=null;this.homeRequests=new Map();restore.call(this,saved);this.state.homeConversationRefs={};for(const mode of ['real','simulation']){const ref=saved.homeConversationRefs?.[mode];if(ref&&nonempty(ref.sessionId)&&ref.sessionId.length<=120&&Number.isInteger(ref.revision)&&ref.revision>=0)this.state.homeConversationRefs[mode]=copy(ref);}for(const field of ['homeMemoryRevoked','homeMemoryRevokedRefs']){this.state[field]={};for(const mode of ['real','simulation'])this.state[field][mode]=(Array.isArray(saved[field]?.[mode])?saved[field][mode]:[]).filter(v=>nonempty(v)&&v.length<=150).slice(-100);}this.emit('home.conversation.reset');};
 const reset=World.prototype.reset;World.prototype.reset=function(){this.endHomeConversation();reset.call(this);this.homeSession=null;this.homeRequests=new Map();this.emit('home.conversation.reset');};
 Object.assign(C,{CONVERSATION_POLICIES:policies});
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(root.AgentWorldCore);
})(globalThis);
