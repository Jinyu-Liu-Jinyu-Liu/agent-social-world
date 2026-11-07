/* Thoughtful finds are separate from social achievements and never imply a purchase. */
(function(root){
'use strict';
function install(C){
 const {World}=C,copy=x=>JSON.parse(JSON.stringify(x));
 const CAMERA={id:'demo-care-camera',format:'newspaper',title:'散步时，也许用得上的小相机',name:'为你带回的一张报纸',reason:'我在广场看到一个小相机体验摊，就想到了你。你喜欢周末慢慢散步，又想随手留下一点风景，所以我把这张介绍带回来了。',preference:'演示偏好：喜欢周末散步，想了解轻便、简单的相机。',origin:'广场的小相机体验摊（虚构示例）',source:'策划演示 · thoughtful-camera-v1',isDemo:true,status:'new',facts:['报纸介绍的是轻便相机的体验活动。','没有真实店铺、价格或折扣数据。'],considerations:['先试握持、重量和操作，再决定是否适合你。','如果手机已经够用，也可以先不买。']};
 const ANSWERS={why:'我想到的是你散步时想轻装一点，也想把喜欢的光线留下来。所以我先带回一张介绍，等你有兴趣时再一起看。',details:'我会先帮你看重量、操作是否简单、总预算和退换条件，再和你现在的手机比较。这个演示没有真实型号或价格，具体信息要向店铺核实。',shop:'这是虚构的广场体验摊。正式接入后，我会告诉你消息来源、更新时间，以及店铺有没有提供赞助；只展示获准分享、实际查到的信息。',default:'这张报纸是我想到你时带回的小发现。你可以问我为什么选它、需要核对什么，或者消息从哪里来。这个演示使用预写回答，真实 Agent 还未连接。'};
 World.prototype.ensureCare=function(){this.state.careFinds=this.state.careFinds||[];};
 World.prototype.seedCareDemo=function(){this.ensureCare();if(this.state.careSeeded||this.externalControl||this.budgetRequired||this.source!=='sample')return;this.state.careSeeded=true;this.state.careFinds.push(copy(CAMERA));this.emit('care.available',{id:CAMERA.id,isDemo:true});};
 World.prototype.getFinds=function(){this.ensureCare();return copy(this.state.careFinds);};
 World.prototype.ingestFind=function(input){
  this.ensureCare();if(!input||typeof input.id!=='string'||!input.id||typeof input.title!=='string'||typeof input.reason!=='string'||typeof input.source!=='string'||typeof input.isDemo!=='boolean'||!['newspaper','sample','model'].includes(input.format))throw new Error('A find needs an ID, title, reason, format, source and demo marker.');
  const old=this.state.careFinds.find(f=>f.id===input.id);if(old)return {duplicate:true,id:old.id};
  if(this.state.careFinds.length>=30)throw new Error('The finds shelf is full.');
  const text=x=>typeof x==='string'?x.slice(0,1500):'';
  this.state.careFinds.push({id:input.id.slice(0,120),format:input.format,title:text(input.title),name:text(input.name||input.title),reason:text(input.reason),preference:text(input.preference),origin:text(input.origin),source:text(input.source),isDemo:input.isDemo,status:'new',facts:(input.facts||[]).filter(x=>typeof x==='string').slice(0,8).map(text),considerations:(input.considerations||[]).filter(x=>typeof x==='string').slice(0,8).map(text)});this.emit('care.available',{id:input.id,isDemo:input.isDemo});return {id:input.id};
 };
 World.prototype.openFind=function(id){this.ensureCare();const f=this.state.careFinds.find(f=>f.id===id);if(!f)throw new Error('Find unavailable.');if(!f.openedAt)f.openedAt=new Date().toISOString();if(f.status==='new')f.status='opened';this.emit('care.opened',{id});return copy(f);};
 World.prototype.keepFind=function(id){this.openFind(id);const f=this.state.careFinds.find(f=>f.id===id);f.status='saved';this.emit('care.saved',{id});};
 World.prototype.askFind=async function(id,question){this.ensureCare();const f=this.state.careFinds.find(f=>f.id===id);if(!f||typeof question!=='string'||!question.trim()||question.length>500)throw new Error('Ask a question of 1–500 characters.');
  if(this.adapters.care){this.guardBudget(1);const result=await this.withTimeout(this.adapters.care({find:copy(f),question}));if(!result||typeof result.text!=='string'||typeof result.source!=='string'||typeof result.isDemo!=='boolean')throw new Error('The Agent has not returned a sourced answer.');return result;}
  if(!f.isDemo)return {text:'真实 Agent 尚未连接，先保留这个问题。',source:f.source,isDemo:false,unavailable:true};
  const key=/为什么|适合|why|for me/i.test(question)?'why':/店|哪里|来源|shop|source|where/i.test(question)?'shop':/核对|了解|详情|预算|price|check|detail|budget|more/i.test(question)?'details':'default';
  return {text:ANSWERS[key],source:'策划演示 · 预写问答',isDemo:true};
 };
 const restore=World.prototype.restore;World.prototype.restore=function(s){restore.call(this,s);this.state.careSeeded=s.careSeeded===true;this.state.careFinds=[];for(const f of (Array.isArray(s.careFinds)?s.careFinds:[]).slice(0,30)){try{this.ingestFind(f);const saved=this.state.careFinds.at(-1);saved.status=['new','opened','saved'].includes(f.status)?f.status:'new';saved.openedAt=typeof f.openedAt==='string'?f.openedAt:null;}catch{/* Ignore malformed optional shelf entries. */}}this.emit('care.restored');};
 Object.assign(C,{CAMERA,CARE_ANSWERS:ANSWERS});
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(root.AgentWorldCore);
})(globalThis);
