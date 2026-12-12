'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function bounds(w,h){return {x:Math.ceil(w*.105),y:Math.ceil(h*.18),right:Math.floor(w*.895),bottom:Math.floor(h*.64)};}
function crop(w,h,anchor,level){const b=bounds(w,h),side=Math.min(b.right-b.x,b.bottom-b.y,Math.min(w,h)*(.10+Math.max(0,Math.min(4,level))*.09));return {sx:clamp(anchor.x*w-side/2,b.x,b.right-side),sy:clamp(anchor.y*h-side/2,b.y,b.bottom-side),side};}
function chooseAnchor(w,h,pixels,previous=[],random=Math.random){
 const b=bounds(w,h),candidates=[];
 for(let i=0;i<80;i++){
  const a={x:(b.x+(b.right-b.x)*random())/w,y:(b.y+(b.bottom-b.y)*random())/h};
  const c=crop(w,h,a,0);let sum=0,sq=0,n=0,edges=0,last=null;
  for(let y=Math.ceil(c.sy);y<c.sy+c.side;y+=Math.max(1,Math.floor(c.side/12))){
   last=null;for(let x=Math.ceil(c.sx);x<c.sx+c.side;x+=Math.max(1,Math.floor(c.side/12))){
    const p=(y*w+x)*4,v=(pixels[p]*.299+pixels[p+1]*.587+pixels[p+2]*.114)*(pixels[p+3]/255);
    sum+=v;sq+=v*v;n++;if(last!==null)edges+=Math.abs(v-last);last=v;
   }
  }
  const variance=n?Math.max(0,sq/n-(sum/n)**2):0;
  const near=previous.some(p=>Math.hypot((p.x-a.x)*w,(p.y-a.y)*h)<c.side*.75);
  const score=Math.sqrt(variance)+edges/Math.max(1,n);
  candidates.push({a,score,near});
 }
 const good=candidates.filter(c=>!c.near&&c.score>=13);if(good.length)return good[Math.min(good.length-1,Math.floor(random()*good.length))].a;
 return candidates.sort((a,b)=>(b.score-(b.near?30:0))-(a.score-(a.near?30:0)))[0].a;
}
function activeIds(ids,afk,votes){return [...ids].filter(id=>!afk?.has(id)||votes?.has(id));}
function allDone(ids,afk,votes){return activeIds(ids,afk,votes).every(id=>votes.has(id));}
module.exports={bounds,crop,chooseAnchor,activeIds,allDone};
