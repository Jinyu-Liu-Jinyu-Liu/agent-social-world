/* Keep the previous decoded sprite visible until the next frame is ready. */
(function(root){
'use strict';
class SpriteCache{
 constructor(load){this.load=load||SpriteCache.decode;this.frames=new Map();this.requested=new WeakMap();}
 static decode(url){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{const ready=image.decode?image.decode():Promise.resolve();ready.then(()=>resolve(image),reject);};image.onerror=()=>reject(new Error('Sprite unavailable: '+url));image.src=url;});}
 ready(url){let frame=this.frames.get(url);if(!frame){frame={ready:false,promise:null};frame.promise=Promise.resolve().then(()=>this.load(url)).then(image=>{frame.ready=true;frame.image=image;return image;}).catch(()=>null);this.frames.set(url,frame);}return frame;}
 warm(skin){const base='assets/animation/pet-'+skin;for(const state of ['idle','sleep',...Array.from({length:4},(_,i)=>'walk-'+i),...Array.from({length:skin>=6?3:4},(_,i)=>(skin>=6?'fly-':'board-')+i)])this.ready(base+'-'+state+'.png');}
 show(image,url,onCommit){
  this.requested.set(image,url);const frame=this.ready(url);
  const commit=()=>{if(this.requested.get(image)!==url||image.isConnected===false)return false;if(image.getAttribute('src')!==url)image.setAttribute('src',url);if(onCommit)onCommit(url);return true;};
  if(frame.ready)return Promise.resolve(commit());
  return frame.promise.then(loaded=>loaded?commit():false);
 }
}
if(typeof module!=='undefined'&&module.exports)module.exports=SpriteCache;else root.AgentSpriteCache=SpriteCache;
})(globalThis);
