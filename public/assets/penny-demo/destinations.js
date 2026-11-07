/* Place IDs are shared by the map, the scene entrances and structured Agent commands. */
(function(root){
'use strict';
function install(C){
 const {World,ROOMS,SPAWN,EXITS,OBJECTS,lightAt}=C,copy=x=>JSON.parse(JSON.stringify(x));
 const error=(code,message)=>{throw Object.assign(new Error(message),{code});};
 const DESTINATIONS=[
  {id:'library-corner',scene:'library',name:'图书角',group:'单人 · 室内',x:18,y:29,stand:{x:34,y:50},cost:40,activities:['reading']},
  {id:'outdoor-corner',scene:'outdoors',name:'户外角',group:'单人 · 户外',x:51,y:25,stand:{x:52,y:36},cost:30,activities:['fishing','stargazing']},
  {id:'cooperation-cottage',scene:'workshop',name:'合作小屋',group:'多人 · 室内',x:85,y:24,stand:{x:72,y:48},cost:160,activities:['sample-collaboration']}
 ];
 const CONTENT={
  reading:{title:'把纸船变成一个留言盒',summary:'读到一个小故事：纸船不只可以漂走，也能折成一个收集留言的小盒子。',text:'小狐狸折了一只纸船，想把一句问候送到河对岸。小猫却把船留在窗台上，每天放进去一张写着小发现的纸条。\n\n等雨停了，它们发现：一件东西可以有两种用途。一个想法不必先分出谁对谁错，可以分别试一小步。\n\n这是策划的虚构故事，不是动物真的经历过的事件。',reflection:'同一件小东西，也许可以同时承载两种想法。',source:'本地策划阅读片段 · paper-boat-note-box-v1',fiction:true},
  fishing:{title:'一片叶子的小航线',summary:'在虚构观察片段中，读到一片叶子沿着水流绕过石头的故事。',text:'池塘边，一片叶子慢慢靠近石头，又顺着弯弯的水纹绕开。小动物在笔记上画了三条可能的路线，没有急着选出最好的一条。\n\n它想：下一次遇到绕不过去的问题，也许可以先换一条小路。\n\n这是供 Demo 阅读的虚构观察，不是实时天气、钓鱼记录或自然知识结论。',reflection:'这让我想到，遇到阻碍时可以先试一个小的替代方案。',source:'本地策划观察片段 · leaf-route-v1',fiction:true},
  stargazing:{title:'给星空留一点空白',summary:'在虚构星空片段中，读到两只动物用不同方式连接同一组星点。',text:'一只小动物把三个星点连成一艘船，另一只连成了一把小雨伞。它们把两张图并排放着，没有擦掉任何一张。\n\n相同的起点，也可以长出不同的故事。\n\n这是虚构星空故事，没有使用真实天文观测或当前星图。',reflection:'可以先把不同的解释并排留着，再慢慢了解。',source:'本地策划星空片段 · two-star-pictures-v1',fiction:true},
  'sample-collaboration':{title:'纸飞机草图 · 示例回放',summary:'示例回放里，两位伙伴留下了两种纸飞机尝试：先仔细定折线，或先试飞再调整，没有宣布哪一种获胜。',text:'这是预制的双人协作回放，不是团队活动引擎正在运行。\n\n伙伴一建议先把折线标清楚；伙伴二建议先折一版试飞。示例成果把两种办法放进同一张草图，保留了各自的贡献。\n\n真实接入后，这里只显示活动服务实际返回、获准公开的内容。',reflection:'也许可以把事先规划和小步试验放在同一个过程里。',source:'预制双人活动回放 · paper-plane-sample-v1（未运行真实活动引擎）',fiction:true}
 };
 for(const d of DESTINATIONS){if(!ROOMS.includes(d.scene))ROOMS.push(d.scene);SPAWN[d.scene]={x:14,y:84};EXITS[d.scene]={x:10,y:90};OBJECTS[d.scene]=[];}
 World.prototype.ensureDestinations=function(){this.state.visits=this.state.visits||[];this.visitTasks=this.visitTasks||new Map();};
 World.prototype.destinations=function(date=new Date()){this.ensureDestinations();
  const dark=this.activityLight!==undefined?this.activityLight<.15:lightAt(date,this.location).daylight<.15;
  return DESTINATIONS.map(d=>({...copy(d),availableActivities:d.activities.filter(a=>a!=='stargazing'||dark),night:dark,publicAgents:this.visibleAgents().filter(a=>a.scene===d.scene).map(a=>({id:a.id,name:a.name,status:a.action})),latestVisit:this.state.visits.filter(v=>v.destinationId===d.id).at(-1)||null}));
 };
 World.prototype.pickDestination=function(){
  const b=this.budgetState();if(b.status!=='available')return null;
  const options=this.destinations().filter(d=>d.cost<=b.remaining&&(d.scene!=='workshop'||this.visibleAgents().some(a=>a.id!=='self'&&a.scene==='plaza'&&a.action==='idle')));
  return options.length?options[Math.min(options.length-1,Math.floor(this.random()*options.length))]:null;
 };
 World.prototype.visitDestination=async function(destinationId,{id,activityId}={}){
  this.ensureDestinations();const destination=this.destinations().find(d=>d.id===destinationId);if(!destination)error('INVALID_DESTINATION','没有这个地点');
  id=id||'visit-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  if(this.visitTasks.has(id))return this.visitTasks.get(id);
  const old=this.state.visits.find(v=>v.id===id);if(old){if(old.destinationId!==destinationId)error('VISIT_CONFLICT','同一访问编号不能换地点');return {...copy(old),duplicate:true};}
  const chosen=activityId||(destination.scene==='outdoors'&&destination.night?'stargazing':destination.availableActivities[0]);
  if(!destination.availableActivities.includes(chosen))error('ACTIVITY_CLOSED','这个活动现在未开放；观星要等夜晚');
  const local=this.state.budget.isDemo&&!this.budgetRequired;
  this.guardBudget(local?destination.cost:1);
  const partner=destination.scene==='workshop'?this.visibleAgents().find(a=>a.id!=='self'&&a.scene==='plaza'&&a.action==='idle'):null;
  const visit={id,destinationId,activityId:chosen,status:'en_route',startedAt:new Date().toISOString(),resultId:null,isDemo:local,partnerId:partner?.id||null};this.state.visits.push(visit);this.emit('visit.started',{visitId:id,destinationId,isDemo:local});
  let task;task=(async()=>{
   try{
    if(this.self.scene!=='plaza'&&this.self.scene!==destination.scene)await this.travel('plaza');
    if(this.self.scene==='plaza')await this.walk(destination.stand);
    await this.travel(destination.scene);const token=this.generation;
    const trip=this.state.excursion;if(trip){trip.phase='visiting';trip.activeVisitId=id;trip.visitedDestination=destinationId;}
    if(destination.scene==='workshop'&&!partner){visit.status='waiting';visit.waitUntil=Date.now()+6000;this.emit('visit.waiting',{visitId:id,reason:'no_partner'});return copy(visit);}
    if(!local&&!this.adapters.activity){visit.status='waiting';visit.waitUntil=Date.now()+6000;this.emit('visit.waiting',{visitId:id,reason:'adapter_missing'});return copy(visit);}
    let result;
    if(local){
     visit.status=destination.scene==='workshop'?'sample_replay':'reading';this.self.action=destination.scene==='workshop'?'replaying':'reading';this.emit('visit.content',{visitId:id,destinationId,activityId:chosen,isDemo:true});
     if(this.speed)await new Promise(r=>setTimeout(r,(destination.scene==='workshop'?8000:6500)*this.speed));
     const c=CONTENT[chosen];result={id:'result-'+id,kind:'activity',participants:partner?['self',partner.id]:['self'],completionStatus:'completed',shareable:true,summary:c.summary,reflection:c.reflection,keepsake:destination.scene==='workshop'?'纸飞机草图（示例）':null,source:c.source,isDemo:true,isFiction:true,contentId:chosen};
    }else{
     visit.status='waiting';this.emit('visit.waiting',{visitId:id,reason:'activity_service'});
     const reply=await this.withTimeout(this.adapters.activity({visitId:id,destinationId,activityId:chosen,partnerId:partner?.id||null,budget:this.budgetSummary()}));
     if(!reply?.result){visit.status='waiting';visit.waitUntil=Date.now()+6000;return copy(visit);}result=reply.result;
     if(result.isDemo!==false)error('INVALID_RESULT','真实活动接口不能用演示结果冒充完成');
    }
    if(token!==this.generation||this.self.scene!==destination.scene)error('CANCELLED','活动已停止');
    this.guardBudget(local?destination.cost:1);
    this.ingestResult(result);if(local)this.spendDemo(id,destination.cost);
    visit.resultId=result.id;visit.status=result.completionStatus==='completed'?'completed':'incomplete';visit.finishedAt=new Date().toISOString();if(token===this.generation)this.self.action='idle';this.emit('visit.completed',{visitId:id,destinationId,resultId:result.id,isDemo:result.isDemo});return copy(visit);
   }catch(e){visit.status=e.code==='CANCELLED'||e.code==='BUDGET_EXHAUSTED'?'incomplete':'unconfirmed';this.emit('visit.stopped',{visitId:id,code:e.code||'ERROR'});throw e;}
  })().finally(()=>{if(this.visitTasks.get(id)===task)this.visitTasks.delete(id);});this.visitTasks.set(id,task);return task;
 };
 const observe=World.prototype.observe;World.prototype.observe=function(){return {...observe.call(this),destinations:this.destinations().map(d=>({id:d.id,name:d.name,scene:d.scene,group:d.group,availableActivities:d.availableActivities,cost:d.cost})),latestVisit:copy((this.state.visits||[]).at(-1)||null)};};
 const snap=World.prototype.snapshot;World.prototype.snapshot=function(){return snap.call(this);};
 const restore=World.prototype.restore;World.prototype.restore=function(s){restore.call(this,s);this.state.visits=Array.isArray(s.visits)?s.visits.filter(v=>v&&typeof v.id==='string'&&DESTINATIONS.some(d=>d.id===v.destinationId)&&CONTENT[v.activityId]).slice(-100).map(v=>({...copy(v),status:['en_route','reading','sample_replay'].includes(v.status)?'incomplete':v.status})):[];this.visitTasks=new Map();this.emit('destinations.restored');};
 const reset=World.prototype.reset;World.prototype.reset=function(){reset.call(this);this.state.visits=[];this.visitTasks=new Map();};
 Object.assign(C,{DESTINATIONS,CONTENT});
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(root.AgentWorldCore);
})(globalThis);
