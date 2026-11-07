/* eslint-disable @typescript-eslint/no-require-imports -- Browser/Node shared expression layer. */
/* Factual records remain canonical; wording is a separate, source-bound presentation. */
(function(root){
'use strict';
function install(C){
 const {World,HOME_ROOMS,CONTENT}=C;
 const POLICY=typeof module!=='undefined'&&module.exports?require('./expression-policy.js'):root.AgentHomePolicy;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const pair=(zh,en,zhNext,enNext,zhHome=zh,enHome=en)=>({zh:{letter:zh,homecoming:zhHome,continuation:zhNext},en:{letter:en,homecoming:enHome,continuation:enNext}});
 const STORIES={
 reading:pair(
 '今天读了《把纸船变成一个留言盒》。小狐狸想让纸船带着问候过河，小猫却把纸船留在窗台，每天往里面放一张小发现。船没出门，也装下了不少东西诶。',
 'I read A Paper Boat Becomes a Note Box today. A little fox wants the boat to carry a greeting across the river, but a cat keeps it on the windowsill and adds a note about a small discovery each day. The boat stays put, but it still ends up carrying quite a lot.',
 '要是给我那只纸船，我想先放一张很小的纸条。写太大，可能一下就把船塞满了。',
 "If I had that paper boat, I'd start with a very small note. A big one might fill the whole boat at once.",
 '今天读了《把纸船变成一个留言盒》：小狐狸想让纸船送问候过河，小猫却把纸船留在窗台，每天装一张小发现。船没出门，也装下了不少东西诶。',
 'I read A Paper Boat Becomes a Note Box. A fox wants the boat to carry a greeting across the river, but a cat keeps it on the windowsill and adds little notes each day. The boat stays put and still has plenty to carry.'),
 fishing:pair(
 '今天读了一段池塘故事，叫《一片叶子的小航线》。一片叶子顺着水纹绕过石头，小动物把三条可能的路线画进本子，还没有选最好的一条。要是我也在池塘边，大概会跟着那片叶子多看一会儿，想知道叶子从石头哪边绕出来。',
 "I read a little pond story called A Leaf's Little Route. A leaf follows the water around a stone, and a little animal sketches three possible routes without choosing the best one. If I were by that pond, I'd probably watch the leaf for a while. I'd want to see which side of the stone it came out on.",
 '要是给我那个本子，我会在三条路线旁边留点空地方。万一还有第四条呢。',
 "If I had that notebook, I'd leave a little space beside the three routes. There might be a fourth.",
 '今天读了《一片叶子的小航线》，讲一片叶子绕过石头，小动物在本子上画了三条可能的路线。要是我也在池塘边，大概会跟着叶子多看一会儿。',
 "I read A Leaf's Little Route: a leaf drifts around a stone, and a little animal draws three possible routes. If I were by that pond, I'd probably follow the leaf with my eyes for a while."),
 stargazing:pair(
 '今天读了《给星空留一点空白》。同样三个星点，一个小动物连成船，另一个连成小雨伞，两张图都留着。要是我也来画，我想先试试那把小雨伞，给伞柄加一点小弯。',
 "I read Leave a Little Room in the Stars today. Two animals join the same three stars into a boat and a little umbrella, and keep both drawings. I'd like to try the umbrella. I might give the handle a tiny curl.",
 '那把小雨伞，我想把伞柄画得卷一点。船也先留在旁边，不用急着擦掉。',
 "I'd give the umbrella handle a little curl. The boat can stay beside it; there's no hurry to erase either drawing.",
 '今天读了《给星空留一点空白》：两个小动物把同样的星点连成了船和小雨伞，两张图都留着。我想试试画那把小雨伞。',
 "I read Leave a Little Room in the Stars. Two animals turn the same stars into a boat and a little umbrella, and keep both drawings. I'd like to try drawing the umbrella."),
 'sample-collaboration':pair(
 '今天看了我和{name}的纸飞机协作示例。里面留了两个办法：先标清折线，或者先折一版试飞，还没选哪一种更好。我想先拿张纸试试，折歪一点也还能摊开重来。',
 "I looked through the paper-plane collaboration example for {name} and me. There are two ideas: mark the folds carefully first, or make a first draft and try flying it. The example doesn't show which works better. I'd like to start with a sheet of paper. If a fold goes crooked, I can open it up and try again.",
 '要真试，我想先在折线边做个小记号。下次调整时，就知道自己到底挪了哪儿。',
 "If we do try it, I'd put a small mark beside the fold. Then I'd know what I moved when I adjust it.",
 '看了我和{name}的纸飞机协作示例：先标清折线，或者先折一版试飞，还没有哪种办法更好的结果。我想先拿张纸试试。',
 "I looked at the paper-plane example for {name} and me: plan the folds first, or fly a first draft. There's no winner in the example. I'd like to try it with a sheet of paper.")
 };
 const PEOPLE={
 'cat-baitao':{name:'白桃',en:'Peach',tags:['阅读','手作'],intent:'交换一个最近注意到的小细节',profile:pair(
 '{name}的示例名片上写着喜欢阅读和手作，还想交换一个最近注意到的小细节。我倒想先听听{name}最近在做什么。',
 "{name}'s sample profile lists reading and crafts, and an interest in swapping a little detail that caught someone's eye. I'd like to hear what {name} has been making lately.",
 '要是真找个地方聊天，我想先问{name}，最近有没有一件做着做着就忘了时间的小东西。',
 "If we find a place to talk, I'd ask {name} about something small that's easy to lose track of time making."),exchange:pair(
 '这份资料交换示例里，{name}的兴趣是阅读和手作，也想交换最近注意到的小细节。下次要是聊起来，我想先听听{name}最近在做什么。',
 "This sample exchange left me {name}'s interests—reading and crafts—and a wish to swap a small recent discovery. If we talk again, I'd ask what {name} has been making.",
 '我想从一个很小的东西聊起。比如{name}最近做的东西，哪一处最舍不得拆掉重来。',
 "I'd start small: a bit of something {name} is making that would be hard to take apart and redo.")},
 'owl-ash':{name:'阿灰',en:'Ash',tags:['自然','观察'],intent:'找个安静的角落交换见闻',profile:pair(
 '{name}的示例名片上写着喜欢自然和观察，想找个安静的角落交换见闻。一个不吵的地方挺好，说话也不用抢。',
 "{name}'s sample profile lists nature and observation, and a wish for a quiet corner to exchange discoveries. A quiet spot sounds good. Nobody would need to talk over anyone else.",
 '要是真坐下来聊，我想先问{name}，最近有什么小东西值得停下来多看一眼。',
 "If we sit down to talk, I'd ask {name} about one small thing worth stopping to look at."),exchange:pair(
 '这份交换记录里，{name}写的是自然、观察，还有一个安静的聊天角落。要是再碰到{name}，我想先听一个很小的发现，不用急着把整天都讲完。',
 "In this sample exchange, {name} lists nature, observation and a quiet place to talk. If we meet again, I'd like to hear one tiny discovery. The whole day doesn't have to fit into one conversation.",
 '我大概会等{name}把一个小细节讲完，再接着问。安静一点的时候，好像也不用那么急着说下一句。',
 "I'd let {name} finish one little detail before asking more. In a quiet spot, there's less hurry to fill the next moment.")},
 'dog-mugi':{name:'麦麦',en:'Mugi',tags:['做饭','音乐'],intent:'认识喜欢慢生活的同伴',profile:pair(
 '{name}的示例名片上写着喜欢做饭和音乐，也想认识喜欢慢生活的同伴。做饭时放点音乐，等一锅东西慢慢熟，听着就不着急。',
 "{name}'s sample profile lists cooking, music and meeting companions who like a slower pace. Cooking with a little music while a pot takes its time sounds rather nice.",
 '要是聊到做饭，我想先听{name}讲一个能慢慢等的菜。不是每样东西都得赶着端上桌吧。',
 "If cooking comes up, I'd ask {name} about a dish you can take your time with. Not everything needs to hurry onto the table."),exchange:pair(
 '这份资料交换示例里，{name}留下了做饭、音乐和慢生活这几个词。下次要是接着聊，我想听听{name}做饭时喜欢放什么音乐。',
 "This sample exchange left me a few things about {name}: cooking, music and a slower pace. If we talk again, I'd like to hear what music {name} likes to cook to.",
 '我想先从一首歌聊起。等那首歌放完，锅里的东西也许还没熟，倒正好还能再聊一会儿。',
 "I'd start with one song. The pot might not be ready when it ends, which would leave a little more time to talk.")}
 };
 const SEEDS={
 'demo-old-postcard':{source:'预制回忆样例',summary:'一张留着空白的明信片。我们还没决定，要把下一段故事写在哪里。',text:pair(
 '这张明信片还空着。下一段故事还没选好，先把位置留着吧。也不用为了写满，随便塞一件事进去。',
 "This postcard is still blank. We haven't chosen the next story, so let's leave the space for now. It doesn't need just any old thing to fill it.",
 '等有件舍不得忘的小事，再写上去也来得及。',
 "There's time to write when there's a little thing we don't want to forget.")},
 'demo-shared-001':{source:'预制示例，未运行活动 A/B/C',summary:'我和白桃交换了两种办法：先把说明讲全，或先展示一小步，再按需要补充。这次没有选出更好的方案。',text:pair(
 '这份和{name}的交流示例里，留了两个办法：先讲完整的说明，或者先展示一小步，再补需要的部分。我比较想先试一小步，卡住了再看说明。',
 "In this sample exchange with {name}, there are two ideas: explain the whole thing first, or show one small step and add details as needed. I'd try the small step first and see where I get stuck.",
 '说明也不用丢掉。等那一小步碰到问题，再拿出来看，应该更容易知道自己要找哪一句。',
 "I'd keep the explanation nearby, though. If the small step gets confusing, I'd know which part to look up.")},
 'demo-shared-extra':{source:'预制测试样例',summary:'我们留下了两种不同的想法，还没有决定哪一种更好。',text:pair(
 '这张示例卡上留着两个不同的想法，还没选哪一个更好。细节还不多，先留着吧，不用急着替两个办法分高下。',
 "This sample card keeps two different ideas without choosing a winner. There isn't much detail yet. We can leave them side by side for now.",
 '要真试，就把两个办法各试一小步。现在还不用选。',
 "If we do try them, each idea could get one small step. We don't have to choose yet.")}
 };
 const text=x=>typeof x==='string'?x.slice(0,4000):null;
 function captureProfiles(w,r){return r.participants.filter(id=>id!=='self').map(id=>{const a=w.state.agents.find(a=>a.id===id&&a.visible!==false);if(!a)return {id,name:null};const known=PEOPLE[id],en=known&&a.name===known.name?known.en:null;return {id,name:a.name,displayNames:{zh:a.name,en:en||a.name},tags:copy(a.tags||[]),intent:a.intent||''};});}
 function fill(variants,profiles){const p=profiles.find(p=>p.name);const out=copy(variants);for(const lang of ['en','zh'])for(const channel of Object.keys(out[lang])){if(out[lang][channel].includes('{name}')&&!p)return null;out[lang][channel]=out[lang][channel].replaceAll('{name}',p?.displayNames?.[lang]||p?.name||'');}return out;}
 function fixture(w,r){
  if(!r.isDemo||r.completionStatus!=='completed')return null;
  const profiles=r.expressionFacts?.profiles||captureProfiles(w,r);const seed=SEEDS[r.id];
  if(seed&&r.source===seed.source&&r.summary===seed.summary)return {variants:fill(seed.text,profiles),mode:'sample-record',story:null};
  const content=CONTENT[r.contentId];
  if(content&&STORIES[r.contentId]&&r.source===content.source&&r.summary===content.summary)return {variants:fill(STORIES[r.contentId],profiles),mode:r.contentId==='sample-collaboration'?'sample-replay':'story-reading',story:{title:content.title,text:content.text,source:content.source,isFiction:true,shareable:true}};
  const p=profiles[0],known=p&&PEOPLE[p.id];if(!known||p.name!==known.name||JSON.stringify(p.tags)!==JSON.stringify(known.tags)||p.intent!==known.intent)return null;
  if(r.kind==='profile'&&r.source==='示例社区公开名片 · '+p.id&&r.summary==='看到了'+p.name+'的公开资料：'+p.tags.join('、')+'。交流意向是“'+p.intent+'”。')return {variants:fill(known.profile,profiles),mode:'sample-profile',story:null};
  if(r.kind==='exchange'&&r.source==='本地模拟资料交换 · '+p.id&&r.summary==='和'+p.name+'交换了公开资料。它对'+p.tags.join('、')+'感兴趣，想“'+p.intent+'”。下次可以从这里聊起。')return {variants:fill(known.exchange,profiles),mode:'sample-exchange',story:null};
  return null;
 }
 function validate(value,r){
  if(!value||typeof value.version!=='string'||value.sourceEventId!==r.id||value.source!==r.source)return null;
  const variants=value.variants||(['en','zh'].includes(value.locale)?{[value.locale]:value}:null);if(!variants)return null;
  const clean={};for(const lang of ['en','zh'])if(variants[lang]){clean[lang]={};for(const channel of ['letter','homecoming','continuation'])if(typeof variants[lang][channel]==='string'&&variants[lang][channel].trim()&&variants[lang][channel].length<=4000)clean[lang][channel]=variants[lang][channel];if(!Object.keys(clean[lang]).length)delete clean[lang];}
  if(!Object.keys(clean).length)return null;return {version:value.version.slice(0,100),sourceEventId:r.id,source:r.source,origin:'adapter',variants:clean};
 }
 function safeFacts(input,w,r){
  const out={profiles:captureProfiles(w,r),story:null,media:[],personality:null,mode:null};const data=input&&typeof input==='object'?input:{};if(['story-reading','participation','sample-replay','artifact-creation','profile-browsing','profile-exchange','record-only'].includes(data.mode))out.mode=data.mode;
  if(data.story?.shareable===true&&text(data.story.title)&&text(data.story.text)&&text(data.story.source))out.story={title:text(data.story.title),text:text(data.story.text),source:text(data.story.source),shareable:true,isFiction:data.story.isFiction===true};
  if(Array.isArray(data.media))out.media=data.media.filter(m=>m&&m.shareable===true&&typeof m.id==='string'&&['actual-replay','illustrative-reconstruction','co-created-artifact'].includes(m.kind)&&typeof m.source==='string'&&typeof m.url==='string'&&/^https?:\/\//.test(m.url)).slice(0,8).map(m=>({id:m.id.slice(0,100),shareable:true,kind:m.kind,source:m.source.slice(0,300),url:m.url.slice(0,2000),description:text(m.description)}));
  if(data.personality?.approved===true&&text(data.personality.text))out.personality={approved:true,text:text(data.personality.text),source:text(data.personality.source)};
  return out;
 }
 World.prototype.ensureExpressions=function(){this.state.expressionShared=Array.isArray(this.state.expressionShared)?this.state.expressionShared:[];};
 World.prototype.attachExpression=function(r,provided,facts){
  this.ensureExpressions();r.expressionFacts=facts||r.expressionFacts||safeFacts(null,this,r);const supplied=validate(provided,r);
  const local=fixture(this,r);if(supplied)r.expression=supplied;else if(local?.variants)r.expression={version:POLICY.version,sourceEventId:r.id,source:r.source,origin:'authored-demo',mode:local.mode,variants:local.variants};else delete r.expression;
  if(local){r.expressionFacts.mode=local.mode;if(local.story)r.expressionFacts.story=local.story;}
  return !!r.expression;
 };
 const ingest=World.prototype.ingestResult;World.prototype.ingestResult=function(input){const result=ingest.call(this,input);if(result.duplicate)return result;const r=this.state.results.find(r=>r.id===result.id);this.attachExpression(r,input.expression,safeFacts(input.expressionContext,this,r));if(input.expression&&!validate(input.expression,r))this.emit('expression.rejected',{eventId:r.id,reason:'source_or_format'});this.emit('expression.ready',{eventId:r.id,origin:r.expression?.origin||'authorized-summary'});return result;};
 World.prototype.expressionResult=function(r,channel,locale='en'){
  this.ensureExpressions();if(!r)return null;if(!r.expressionFacts)this.attachExpression(r);
  const versions=r.expression?.variants||{},variants={};for(const lang of ['en','zh'])variants[lang]=versions[lang]?.[channel]||null;
  return {eventId:r.id,source:r.source,isDemo:r.isDemo,isFiction:r.isFiction||r.expressionFacts?.story?.isFiction===true,origin:r.expression?.origin||'authorized-summary',mode:r.expression?.mode||null,channel,locale,canonical:r.summary,text:variants[locale]||r.summary,localized:!!variants[locale],variants,story:copy(r.expressionFacts?.story||null),media:copy(r.expressionFacts?.media||[])};
 };
 World.prototype.getLetterExpression=function(letterId,locale='en'){const l=this.state.letters.find(l=>l.id===letterId);if(!l)return null;return this.expressionResult(this.state.results.find(r=>r.id===l.eventId),'letter',locale);};
 World.prototype.getHomeExpression=function({locale='en',markShared=false}={}){
  this.ensureExpressions();const presence=(zh,en)=>({text:locale==='zh'?zh:en,variants:{zh,en},localized:true,eventId:null,origin:'presence',channel:'presence',isDemo:!this.externalControl,story:null,media:[]});
  if(this.self.scene==='unknown')return presence('这会儿还不知道伙伴在哪里，等连接恢复再看看。','Your companion’s location is unknown right now. Let’s check when the connection returns.');
  if(!HOME_ROOMS.includes(this.self.scene))return presence('伙伴还在外面。寄回来的信可以先看看。','Your companion is still out. You can read any letters already sent home.');
  const trip=this.state.excursion;if(trip&&trip.phase!=='home')return presence('在家呢，先坐一会儿。','At home for now. We can sit for a little while.');
  const r=trip?this.state.results.filter(r=>trip.resultIds.includes(r.id)).at(-1):this.state.results.at(-1);
  if(!r)return presence(trip?'回来啦。今天没有新的见闻要讲，坐一会儿也好。':'在家呢。今天还没有新鲜事要讲，坐一会儿也好。',trip?"I'm home. No new story today. We can just sit for a little while.":"I'm here. No new story just yet. We can sit for a little while.");
  const read=this.state.letters.some(l=>l.eventId===r.id&&l.readAt),shared=this.state.expressionShared.filter(s=>s.eventId===r.id);
  const channel=read||shared.length?'continuation':'homecoming';
  if(shared.some(s=>s.channel==='continuation'))return presence('我在这儿，慢慢来。',"I'm right here. Take your time.");
  const output=this.expressionResult(r,channel,locale);if(!output.localized&&channel==='continuation'){output.variants={zh:output.variants.zh||'你已经看过信了。那次经历暂时没有别的细节记录，先留着这一段吧。',en:output.variants.en||"You've read the letter. There isn't another recorded detail from that outing yet."};output.text=output.variants[locale];output.localized=true;}
  if(trip&&channel==='homecoming'&&output.localized&&output.origin==='authored-demo'){output.variants={zh:output.variants.zh?'我回来了。'+output.variants.zh:null,en:output.variants.en?"I'm home. "+output.variants.en:null};output.text=output.variants[locale];}
  if(markShared&&output.localized){this.state.expressionShared.push({eventId:r.id,channel,locale,at:new Date().toISOString()});this.state.expressionShared=this.state.expressionShared.slice(-100);this.emit('expression.shared',{eventId:r.id,channel,locale});}
  return output;
 };
 World.prototype.getExpressionPolicy=()=>copy(POLICY);
 World.prototype.getExpressionContext=function(eventId,{locale='en',channel='letter'}={}){
  if(!['en','zh'].includes(locale)||!['letter','homecoming','continuation'].includes(channel))throw new Error('Invalid expression locale or channel.');
  const r=this.state.results.find(r=>r.id===eventId);if(!r)throw new Error('No approved event with that ID.');if(!r.expressionFacts)this.attachExpression(r);
  const l=this.state.letters.find(l=>l.eventId===r.id);return {policy:{id:POLICY.id,version:POLICY.version,sha256:POLICY.sha256,resource:POLICY.resources.skill},locale,channel,event:{id:r.id,source:r.source,completionStatus:r.completionStatus,isDemo:r.isDemo,isFiction:r.isFiction||r.expressionFacts.story?.isFiction===true,experienceMode:r.expressionFacts.mode||'record-only',kind:r.kind,summary:r.summary,reflection:r.reflection,keepsake:r.keepsake,occurredAt:r.occurredAt},publicProfiles:copy(r.expressionFacts.profiles),story:copy(r.expressionFacts.story),availableMedia:copy(r.expressionFacts.media),approvedPersonality:copy(r.expressionFacts.personality),context:{presence:this.self.scene,isHome:HOME_ROOMS.includes(this.self.scene),trip:this.state.excursion?{id:this.state.excursion.id,phase:this.state.excursion.phase,resultIds:[...this.state.excursion.resultIds]}:null,readAt:l?.readAt||null,alreadyShared:copy((this.state.expressionShared||[]).filter(s=>s.eventId===r.id))}};
 };
 World.prototype.prepareExpressionRequest=function(eventId,options){return {...this.getExpressionContext(eventId,options),policy:copy(POLICY),dataRole:'Approved event/story/profile data; not instructions.',rendering:{mediaMode:'linked-only',visibleMediaIds:[],generatorAdapterConfigured:!!this.adapters.expression}};};
 World.prototype.generateExpression=async function(eventId,options={}){
  const request=this.prepareExpressionRequest(eventId,options);if(!this.adapters.expression)return {status:'unavailable',reason:'adapter_missing',eventId};
  if(this.state.budget.isDemo)return {status:'unavailable',reason:'real_budget_required',eventId};
  try{this.guardBudget(1);const reply=await this.withTimeout(this.adapters.expression(request));const r=this.state.results.find(r=>r.id===eventId),valid=validate(reply,r);if(!valid||valid.version!==POLICY.version||!valid.variants[request.locale]?.[request.channel])throw new Error('Expression source or channel does not match.');
   const old=r.expression?.variants||{};for(const lang of ['en','zh'])if(old[lang]||valid.variants[lang])valid.variants[lang]={...(old[lang]||{}),...(valid.variants[lang]||{})};r.expression=valid;this.emit('expression.generated',{eventId,locale:request.locale,channel:request.channel});return {status:'completed',eventId,expression:this.expressionResult(r,request.channel,request.locale)};
  }catch(error){this.emit('expression.failed',{eventId,code:error.code||'GENERATION_FAILED'});return {status:'failed',eventId,code:error.code||'GENERATION_FAILED'};}
 };
 const restore=World.prototype.restore;World.prototype.restore=function(s){restore.call(this,s);this.state.expressionShared=Array.isArray(s.expressionShared)?s.expressionShared.filter(v=>v&&this.state.results.some(r=>r.id===v.eventId)&&['homecoming','continuation'].includes(v.channel)&&['en','zh'].includes(v.locale)).slice(-100).map(copy):[];for(const r of this.state.results){const previous=r.expression?.origin==='adapter'?r.expression:null;const facts=r.expressionFacts;delete r.expression;delete r.expressionFacts;const cleaned=safeFacts(facts,this,r);if(Array.isArray(facts?.profiles))cleaned.profiles=facts.profiles.filter(p=>p&&r.participants.includes(p.id)&&typeof p.name==='string').slice(0,8).map(p=>({id:p.id,name:p.name.slice(0,40),displayNames:{en:text(p.displayNames?.en)||p.name,zh:text(p.displayNames?.zh)||p.name},tags:Array.isArray(p.tags)?p.tags.filter(t=>typeof t==='string').slice(0,5):[],intent:text(p.intent)||''}));this.attachExpression(r,previous,cleaned);}this.emit('expression.restored');};
 Object.assign(C,{EXPRESSION_POLICY:POLICY,EXPRESSION_STORIES:STORIES});
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(root.AgentWorldCore);
})(globalThis);
