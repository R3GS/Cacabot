'use strict';
const recent=new Map();
function fresh(pool,scope,key=x=>typeof x==='object'?JSON.stringify(x):String(x),random=Math.random){
    if(!Array.isArray(pool)||!pool.length)return undefined;
    const old=recent.get(scope)||[],unique=[...new Map(pool.map(x=>[key(x),x])).values()];
    const choices=unique.filter(x=>!old.includes(key(x)));
    const candidates=choices.length?choices:unique.filter(x=>key(x)!==old.at(-1)),available=candidates.length?candidates:unique;
    const pick=available[Math.min(available.length-1,Math.floor(random()*available.length))];
    recent.delete(scope);recent.set(scope,[...old.filter(x=>x!==key(pick)),key(pick)].slice(-Math.min(100,Math.max(1,unique.length-1))));
    if(recent.size>500)recent.delete(recent.keys().next().value);
    return pick;
}
function dailyIndex(dateKey,sign,length){
    const y=Math.floor(dateKey/10000),m=Math.floor(dateKey/100)%100,d=dateKey%100;
    return ((Math.floor(Date.UTC(y,m-1,d)/86400000)*13+sign)%length+length)%length;
}
function nextBirthdayOrder(entries,now=new Date()){
    const fmt=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',day:'numeric',month:'numeric'});
    const parts=Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));
    const today=Number(parts.month)*100+Number(parts.day);
    const key=x=>{const [d,m]=String(x[1]).split('/').map(Number);const n=m*100+d;return n<today?n+1200:n;};
    return [...entries].sort((a,b)=>key(a)-key(b));
}
function text(v){return String(v??'').replace(/<@!?\d+>|<@&\d+>|<#\d+>/g,'').replace(/[*_\x60~]/g,'').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu,'').replace(/\s+/g,' ').trim();}
function board(title,subtitle,rows,{graph=null,name='cacabot.png'}={}){
    const {createCanvas}=require('canvas'),{AttachmentBuilder}=require('discord.js');
    const W=1100,H=168+rows.length*76+(graph?220:0);
    const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    const grad=ctx.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#10182f');grad.addColorStop(1,'#28213d');
    ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
    function rect(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}}
    function txt(value,x,y,size,color,max,align='left'){
        ctx.textAlign=align;ctx.textBaseline='middle';ctx.font=size+'px "LemonMilk", sans-serif';ctx.fillStyle=color;ctx.fillText(text(value),x,y,max);
    }
    rect(14,14,W-28,H-28,22,'rgba(14,20,45,.4)','#d4af37');
    ctx.shadowColor='#d4af37';ctx.shadowBlur=8;txt(title,W/2,53,36,'#ffdb65',W-100,'center');ctx.shadowBlur=0;
    txt(subtitle,W/2,98,19,'#dcd7ea',W-100,'center');
    rows.forEach((row,i)=>{const y=134+i*76;rect(40,y,W-80,64,16,'#171c36',row.accent||'#807a9c');txt(row.label,66,y+32,23,'#f6f2ff',335);const val=text(row.value);ctx.font='20px "LemonMilk", sans-serif';if(ctx.measureText(val).width<=620){txt(val,W-64,y+32,20,row.accent||'#d9d4e4',620,'right');}else{const words=val.split(' ');let first='';while(words.length&&ctx.measureText((first+' '+words[0]).trim()).width<620){first=(first+' '+words.shift()).trim();}txt(first||words.shift(),W-64,y+21,19,row.accent||'#d9d4e4',620,'right');txt(words.join(' '),W-64,y+43,18,row.accent||'#d9d4e4',620,'right');}});
    if(graph){
        const y=144+rows.length*76,max=Math.max(1,...graph.map(x=>x.value)),step=(W-120)/Math.max(1,graph.length);
        txt('ACTIVITÉ DES 7 DERNIERS JOURS',W/2,y+15,19,'#ffdb65',W-100,'center');
        graph.forEach((d,i)=>{const x=60+i*step,bh=Math.max(2,106*d.value/max);rect(x+step*.23,y+148-bh,step*.54,bh,7,'#d4af37');txt(d.value,x+step/2,y+135-bh,15,'#fff',step-8,'center');txt(d.label,x+step/2,y+171,14,'#dcd7ea',step-8,'center');});
    }
    try{return new AttachmentBuilder(canvas.toBuffer('image/png',{compressionLevel:1}),{name});}finally{canvas.width=canvas.height=0;}
}
module.exports={fresh,dailyIndex,nextBirthdayOrder,board};
