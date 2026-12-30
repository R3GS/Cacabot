'use strict';
// Separate compositions sharing the existing Cacabot typography and solid glowing gold.
const GOLD='#FFD700', WHITE='#F4F8FF', MUTED='#A9C3E5', CYAN='#62DFFF', GREEN='#62E6B0';
const clean=v=>String(v??'').replace(/<@!?\d+>|<@&\d+>|<#\d+>/g,'').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu,'').replace(/[*_\x60~]/g,'').replace(/\s+/g,' ').trim();
const num=v=>Number.isFinite(v)?v.toLocaleString('fr-FR'):'—';
function render(name,w,h,paint){
    const {createCanvas}=require('canvas'),{AttachmentBuilder}=require('discord.js');
    const c=createCanvas(w,h),ctx=c.getContext('2d');
    const font=(s,b=true)=>{ctx.font=(b?'bold ':'')+s+'px "LemonMilk", "Sans"';};
    function text(v,x,y,s=24,color=WHITE,align='left',max=w-80,glow=false){
        ctx.save();font(s);const value=clean(v);while(s>14&&ctx.measureText(value).width>max)font(--s);
        ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
        if(glow){ctx.shadowColor=color;ctx.shadowBlur=15;}ctx.fillText(value,x,y,max);ctx.restore();
    }
    function wrap(v,x,y,width,s=25,color=WHITE,align='left',maxLines=3){
        const value=clean(v);let lines=[];
        for(;s>=15;s--){font(s);lines=[];let line='';for(const word of value.split(' ')){const candidate=line?line+' '+word:word;if(line&&ctx.measureText(candidate).width>width){lines.push(line);line=word;}else line=candidate;}if(line)lines.push(line);if(lines.length<=maxLines)break;}
        const step=s*1.25;lines.slice(0,maxLines).forEach((line,i)=>text(line,x,y+(i-(Math.min(lines.length,maxLines)-1)/2)*step,s,color,align,width));
    }
    function rounded(x,y,ww,hh,r=22){r=Math.min(r,ww/2,hh/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+ww-r,y);ctx.quadraticCurveTo(x+ww,y,x+ww,y+r);ctx.lineTo(x+ww,y+hh-r);ctx.quadraticCurveTo(x+ww,y+hh,x+ww-r,y+hh);ctx.lineTo(x+r,y+hh);ctx.quadraticCurveTo(x,y+hh,x,y+hh-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
    function panel(x,y,ww,hh,edge='#315D9C',fill='rgba(8,24,61,.86)',glow=false,r=22){
        ctx.save();rounded(x,y,ww,hh,r);ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=2.5;if(glow){ctx.shadowColor=edge;ctx.shadowBlur=14;}ctx.stroke();}ctx.restore();
    }
    function line(x,y,x2,y2,color,width=2,glow=false){ctx.save();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';if(glow){ctx.shadowColor=color;ctx.shadowBlur=12;}ctx.stroke();ctx.restore();}
    function circle(x,y,r,fill,edge=null,glow=false){ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(edge){ctx.lineWidth=3;ctx.strokeStyle=edge;if(glow){ctx.shadowColor=edge;ctx.shadowBlur=14;}ctx.stroke();}ctx.restore();}
    function bg(accent='#164CB4',accent2='#42216E'){
        const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#06132F');g.addColorStop(.52,'#102A60');g.addColorStop(1,'#080F29');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
        for(const [x,y,r,col] of [[w*.12,h*.13,w*.65,accent],[w*.93,h*.88,w*.55,accent2]]){const halo=ctx.createRadialGradient(x,y,0,x,y,r);halo.addColorStop(0,col+'66');halo.addColorStop(1,col+'00');ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);}
        for(let i=0;i<18;i++)line(w-250+i*17,0,w-470+i*17,180,'rgba(118,170,255,.07)',1);
        panel(15,15,w-30,h-30,GOLD,'rgba(0,0,0,0)',true,22);
    }
    function header(title,sub){text(title,w/2,62,43,GOLD,'center',w-100,true);text(sub,w/2,111,21,MUTED,'center',w-110);line(54,143,w-54,143,'#4567A0',1.5);}
    function icon(kind,x,y,s,color=CYAN){
        ctx.save();ctx.translate(x,y);ctx.scale(s/48,s/48);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';
        function path(points){ctx.beginPath();points.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();}
        if(kind==='chat'){ctx.beginPath();ctx.roundRect?ctx.roundRect(-20,-14,40,27,6):ctx.rect(-20,-14,40,27);ctx.stroke();path([[-8,13],[-12,21],[2,13]]);for(const a of [-9,0,9]){ctx.beginPath();ctx.arc(a,0,2,0,7);ctx.fill();}}
        else if(kind==='calendar'){ctx.strokeRect(-18,-16,36,33);path([[-18,-6],[18,-6]]);for(const a of [-9,9])path([[a,-21],[a,-11]]);for(const a of [-9,0,9])for(const b of [1,9])ctx.fillRect(a-1,b-1,3,3);}
        else if(kind==='quote'){for(const a of [-10,10]){ctx.beginPath();ctx.arc(a,-3,7,0,7);ctx.fill();path([[a+5,0],[a,10],[a-5,13]]);}}
        else if(kind==='trophy'){path([[-13,-18],[13,-18],[11,1],[0,9],[-11,1],[-13,-18]]);path([[-13,-11],[-22,-11],[-19,1],[-11,4]]);path([[13,-11],[22,-11],[19,1],[11,4]]);path([[0,9],[0,20],[-10,20],[10,20]]);}
        else if(kind==='gift'){ctx.strokeRect(-17,-8,34,27);ctx.strokeRect(-20,-14,40,7);path([[0,-14],[0,19]]);ctx.beginPath();ctx.moveTo(0,-14);ctx.bezierCurveTo(-24,-16,-12,-34,0,-14);ctx.bezierCurveTo(12,-34,24,-16,0,-14);ctx.stroke();}
        else if(kind==='check')path([[-13,0],[-4,10],[14,-12]]);
        else if(kind==='lock'){ctx.strokeRect(-12,-1,24,19);ctx.beginPath();ctx.arc(0,-1,9,Math.PI,0);ctx.stroke();}
        else if(kind==='wind'){for(const b of [-10,0,10]){ctx.beginPath();ctx.moveTo(-20,b);ctx.lineTo(11,b);ctx.quadraticCurveTo(22,b,18,b-7);ctx.stroke();}}
        else if(kind==='drop'){ctx.beginPath();ctx.moveTo(0,-20);ctx.bezierCurveTo(-6,-8,-14,2,-14,8);ctx.arc(0,8,14,Math.PI,0,true);ctx.bezierCurveTo(14,2,6,-8,0,-20);ctx.stroke();}
        else if(kind==='clock'){ctx.beginPath();ctx.arc(0,0,19,0,7);ctx.stroke();path([[0,-12],[0,0],[10,6]]);}
        else if(kind==='star'){ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?9:21;const xx=Math.cos(a)*r,yy=Math.sin(a)*r;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.closePath();ctx.stroke();}
        ctx.restore();
    }
    try{paint({ctx,w,h,text,wrap,panel,line,circle,bg,header,icon,rounded});return new AttachmentBuilder(c.toBuffer('image/png',{compressionLevel:1}),{name});}finally{c.width=c.height=0;}
}
function profile({name,messages,joined,quotes,wins,graph}){
    return render('profil.png',1200,820,({ctx,w,text,panel,line,circle,bg,header,icon})=>{
        bg('#1B58C3','#662A8B');header('PROFIL REGAÏEN',name);
        const metrics=[['chat','Messages envoyés',messages,CYAN],['calendar','Membre depuis',joined,'#BCA9FF'],['quote','Citations cultes',quotes,'#F9B8F4']];
        metrics.forEach(([ic,label,value,color],i)=>{const x=46+i*374;panel(x,166,360,144,color,'#0C214B',true);circle(x+48,216,28,'#152F65',color);icon(ic,x+48,216,30,color);text(label,x+93,208,19,MUTED,'left',250);text(value,x+93,252,31,WHITE,'left',250);});
        panel(46,330,1108,127,GOLD,'#101D42',true);
        text('VICTOIRES AUX JEUX QUOTIDIENS',600,354,20,GOLD,'center',1050,true);
        ['MOTUS','RÉBUS','PENDU'].forEach((label,i)=>{const x=46+1108*(i+.5)/3,color=[GREEN,CYAN,'#F6A5CE'][i];text(label,x,391,18,MUTED,'center');text(wins[i],x,428,34,color,'center',310,true);if(i<2)line(46+1108*(i+1)/3,378,46+1108*(i+1)/3,438,'#34568E');});
        panel(46,480,1108,292,'#4A78BA','#0A1D43');
        text('ACTIVITÉ DES 7 DERNIERS JOURS',75,512,23,GOLD,'left',850,true);
        text(num(graph.reduce((a,d)=>a+d.value,0))+' MESSAGES',1125,512,21,CYAN,'right',300);
        const max=Math.max(1,...graph.map(d=>d.value)),left=120,right=1090,top=570,bottom=718,step=(right-left)/Math.max(1,graph.length);
        for(let i=0;i<=3;i++){const y=bottom-i*(bottom-top)/3;line(90,y,1120,y,'rgba(130,178,247,.16)',1);}
        graph.forEach((d,i)=>{const x=left+(i+.5)*step,bh=Math.max(2,d.value/max*(bottom-top)),color=i===graph.length-1?GOLD:CYAN;panel(x-32,bottom-bh,64,bh,null,i===graph.length-1?'#FFD700':'#368BF5',false,8);text(num(d.value),x,bottom-bh-17,19,color,'center',step-8);text(d.label,x,746,18,MUTED,'center',step-8);});
    });
}
function ranking({title,subtitle,entries,personal}){
    const H=180+Math.max(1,entries.length)*86+(personal?104:24);
    return render('classement.png',1200,H,({text,panel,line,circle,bg,header,icon})=>{
        bg('#1849AA','#293A80');header(title,subtitle);
        const max=Math.max(1,...entries.map(d=>d.count));
        if(!entries.length)text('AUCUNE DONNÉE',600,215,32,MUTED,'center');
        entries.forEach((d,i)=>{const y=163+i*86,edge=['#FFD700','#DCE9FC','#ED9C63'][d.rank-1]||'#4567A0';panel(48,y,1104,74,d.self?CYAN:edge,d.self?'#14396A':'#0A1D43',d.rank<=3||d.self,18);circle(94,y+37,27,'#122A56',edge,d.rank<=3);text(d.rank,94,y+37,27,edge,'center',48,d.rank<=3);text(d.name+(d.self?' • TOI':''),140,y+23,25,WHITE,'left',660);text(num(d.count),1118,y+30,31,edge,'right',260);text('MESSAGES',1118,y+55,12,MUTED,'right',200);line(142,y+56,770,y+56,'#243C6A',5);line(142,y+56,142+628*d.count/max,y+56,edge,5,d.rank===1);});
        if(personal){const y=170+Math.max(1,entries.length)*86;panel(48,y,1104,76,GOLD,'#13234D',true);icon('trophy',92,y+38,39,GOLD);text('TON CLASSEMENT',140,y+24,18,MUTED);text(personal,140,y+53,26,GOLD,'left',980,true);}
    });
}
function pomodoro({isWork,cycle,duration,reason,end,participants}){
    return render('pomodoro.png',1200,640,({ctx,text,wrap,panel,line,circle,bg,icon,header})=>{
        const color=isWork?'#FF8098':GREEN;bg(isWork?'#57215A':'#12668E',isWork?'#A92851':'#0D8B74');header(isWork?'CONCENTRATION':'PAUSE','POMODORO • CYCLE '+cycle);
        circle(295,370,176,'#0A1736','#254B78');circle(295,370,159,'#142A50',color,true);
        for(let i=0;i<60;i++){const a=i/60*Math.PI*2-Math.PI/2,r=i%5?145:137;line(295+Math.cos(a)*r,370+Math.sin(a)*r,295+Math.cos(a)*153,370+Math.sin(a)*153,i%5?'#436695':color,i%5?2:4);}
        text(duration,295,352,91,GOLD,'center',235,true);text('MINUTES',295,430,23,WHITE,'center');text('DURÉE DE LA PHASE',295,570,19,MUTED,'center');
        panel(524,177,624,166,color,'#0B2146',true);text('OBJECTIF',550,209,21,color);wrap(reason,550,273,565,30,WHITE,'left',3);
        panel(524,360,624,105,GOLD,'#11234A',true);icon('clock',571,411,44,GOLD);text('FIN DE LA PHASE',625,389,18,MUTED);text(end,625,429,35,GOLD,'left',490,true);
        panel(524,482,624,84,'#4C79B7','#0B2146');text('PARTICIPANTS AU LANCEMENT DE LA PHASE',550,505,17,MUTED,'left',570);text(participants,550,540,27,WHITE);
    });
}
function weatherIcon(ctx,x,y,s,code,circle,line){
    const cloud=()=>{ctx.save();ctx.fillStyle='#DCEEFF';ctx.shadowColor='#9EBFEF';ctx.shadowBlur=12;ctx.beginPath();ctx.arc(x-s*.22,y+s*.02,s*.19,0,7);ctx.arc(x,y-s*.09,s*.27,0,7);ctx.arc(x+s*.23,y+s*.04,s*.18,0,7);ctx.fill();ctx.fillRect(x-s*.23,y+s*.01,s*.46,s*.19);ctx.restore();};
    const sun=(xx,yy,r)=>{circle(xx,yy,r,'#FFD700','#FFF2A6',true);for(let i=0;i<8;i++){const a=i*Math.PI/4;line(xx+Math.cos(a)*(r+5),yy+Math.sin(a)*(r+5),xx+Math.cos(a)*(r+15),yy+Math.sin(a)*(r+15),'#FFD700',3,true);}};
    if(!Number.isFinite(code)){return;}
    if(code===0||code===1){sun(x,y,s*.25);return;}
    if(code===2){sun(x-s*.17,y-s*.17,s*.19);cloud();return;}
    cloud();
    if(code===45||code===48){for(let i=0;i<3;i++)line(x-s*.28,y+s*(.30+i*.11),x+s*.28,y+s*(.30+i*.11),'#9FC9E4',3);return;}
    if(code>=71&&code<=77||code===85||code===86){for(let i=-1;i<=1;i++){const a=x+i*s*.20,b=y+s*.34;line(a-5,b,a+5,b,WHITE,2);line(a,b-5,a,b+5,WHITE,2);}return;}
    if(code>=95){const a=x+s*.02,b=y+s*.20;line(a,b,a-s*.12,b+s*.16,GOLD,4,true);line(a-s*.12,b+s*.16,a+s*.07,b+s*.16,GOLD,4,true);line(a+s*.07,b+s*.16,a-s*.04,b+s*.34,GOLD,4,true);return;}
    if(code>=51)for(let i=-1;i<=1;i++)line(x+i*s*.2,y+s*.25,x+i*s*.2-s*.07,y+s*.42,'#62DFFF',4,true);
}
function weather({city,country,current,description,forecast,localTime}){
    return render('meteo.png',1280,920,({ctx,text,wrap,panel,line,circle,bg,icon})=>{
        bg('#195AC6','#1E738E');
        text('BULLETIN MÉTÉO',52,48,20,GOLD,'left',1000,true);
        text(city,52,111,57,WHITE,'left',1130);text([country,localTime?'HEURE LOCALE '+localTime:''].filter(Boolean).join(' • '),54,168,20,MUTED);
        panel(46,200,1188,280,'#69AAFF','#0D2855',true);
        weatherIcon(ctx,215,322,230,current.weather_code,circle,line);
        text(num(current.temperature_2m)+' °C',390,289,76,WHITE,'left',540);wrap(description,390,360,520,27,CYAN,'left',2);
        text('RESSENTI '+num(current.apparent_temperature)+' °C',390,420,22,MUTED);
        line(900,239,900,442,'#416CA7',2);
        icon('drop',950,284,44,CYAN);text('HUMIDITÉ',998,260,16,MUTED);text(num(current.relative_humidity_2m)+' %',998,302,31,WHITE,'left',210);
        icon('wind',950,387,44,CYAN);text('VENT',998,364,16,MUTED);text(num(current.wind_speed_10m)+' KM/H',998,406,29,WHITE,'left',210);
        text('PRÉVISIONS',52,518,28,GOLD,'left',700,true);
        const days=forecast.slice(0,4),ww=(1188-(days.length-1)*16)/Math.max(1,days.length);
        const values=days.flatMap(d=>[d.min,d.max]).filter(Number.isFinite),min=Math.min(0,...values),max=Math.max(min+1,...values),range=max-min;
        days.forEach((d,i)=>{const x=46+i*(ww+16),cx=x+ww/2;panel(x,551,ww,317,i===0?GOLD:'#5285C2','#0B234A',i===0);
            text(i===0?'AUJOURD’HUI':d.day,cx,581,21,i===0?GOLD:WHITE,'center',ww-22,i===0);
            text(d.date,cx,611,17,MUTED,'center');weatherIcon(ctx,cx,671,94,d.code,circle,line);
            wrap(d.description,cx,738,ww-30,18,WHITE,'center',2);
            text(num(d.min)+'°',x+28,783,23,CYAN);text(num(d.max)+'°',x+ww-28,783,23,'#FFB87A','right');
            line(x+30,811,x+ww-30,811,'#294A77',5);
            if(Number.isFinite(d.min)&&Number.isFinite(d.max)){const span=ww-60;line(x+30+span*(d.min-min)/range,811,x+30+span*(d.max-min)/range,811,'#FFB87A',6);}
            icon('drop',cx-48,843,20,CYAN);text(num(d.rain)+' %',cx+4,843,21,CYAN,'center',110);
        });
        text('DONNÉES OPEN-METEO',640,891,13,MUTED,'center');
    });
}
// Fit text inside its own vertical area, rather than centering a multiline
// reward over the label. Major rewards have separate main and RegaDex zones.
function ladderRewardParts(reward){
    const value=String(reward??'');
    const marker=value.match(/\s*•\s*RegaDex\s*:\s*/i);
    if(!marker)return {main:value,bonus:''};
    return {main:value.slice(0,marker.index).trim(),bonus:'RegaDex : '+value.slice(marker.index+marker[0].length).trim()};
}
function ladder({level,max,page,pages,tiers}){
    const positions=[...tiers].reverse().map(t=>({...t,...ladderRewardParts(t.reward)}));
    const heights=positions.map(t=>t.bonus?186:t.major?164:114);
    const startY=280,gap=19,footerY=startY+heights.reduce((n,h)=>n+h,0)+gap*Math.max(0,positions.length-1)+42;
    return render('bp-paliers.png',1280,footerY+40,({ctx,text,panel,line,circle,bg,header,icon})=>{
        bg('#243C9C','#6E247F');header('BATTLE PASS','ÉCHELLE DES RÉCOMPENSES • PAGE '+(page+1)+'/'+pages);
        panel(48,164,1184,94,GOLD,'#101F48',true);
        text('NIVEAU '+level+' / '+max,72,187,23,GOLD,'left',550,true);
        text('PROGRESSION DE LA SAISON',1207,187,17,MUTED,'right',520);
        const start=75,step=1130/Math.max(1,max);
        for(let n=1;n<=max;n++){const x=start+(n-1)*step;panel(x,220,Math.max(3,step-5),13,null,n<=level?GOLD:'#2C4976',false,5);}
        function rewardText(value,x,top,width,height,maxSize,color){
            const words=clean(value).split(' ').filter(Boolean);
            if(!words.length)return;
            let size=maxSize,lines=[];
            // Measure using the same actual font as text(), and reserve
            // vertical room for every line, including descenders.
            for(;size>=14;size--){
                ctx.font='bold '+size+'px "LemonMilk", "Sans"';
                lines=[];let current='';
                for(const word of words){
                    const candidate=current?current+' '+word:word;
                    if(current&&ctx.measureText(candidate).width>width){lines.push(current);current=word;}else current=candidate;
                }
                if(current)lines.push(current);
                if(lines.length*size*1.25<=height&&lines.every(l=>ctx.measureText(l).width<=width))break;
            }
            size=Math.max(14,size);
            const spacing=size*1.25;
            // Keep each line within the reserved area even for unexpected labels.
            if(lines.length*spacing>height) {
                text(clean(value),x,top+height/2,14,color,'left',width);
                return;
            }
            const first=top+(height-lines.length*spacing)/2+spacing/2;
            lines.forEach((v,i)=>text(v,x,first+i*spacing,size,color,'left',width));
        }
        let y=startY;
        const centers=heights.map((height,i)=>startY+heights.slice(0,i).reduce((n,h)=>n+h+gap,0)+height/2);
        if(centers.length>1)line(131,centers[0],131,centers.at(-1),'#426C9D',5);
        positions.forEach((t,i)=>{
            const height=heights[i],cy=y+height/2,color=t.current?GOLD:t.claimed?GREEN:t.major?GOLD:t.reached?CYAN:'#91A8CE';
            const fill=t.major?'#332345':t.claimed?'#0B353E':'#10254D';
            circle(131,cy,t.major?44:37,'#0B1935',color,t.major||t.current);text(String(t.n).padStart(2,'0'),131,cy,t.major?37:30,color,'center',75,t.major||t.current);
            panel(204,y,1028,height,color,fill,t.major||t.current);
            icon(t.major?'star':t.claimed?'check':t.reached?'gift':'lock',250,cy,t.major?42:38,t.major?GOLD:color);
            text(t.major?'PALIER MAJEUR':'NIVEAU '+t.n,294,y+23,18,t.major?GOLD:MUTED,'left',620,t.major);
            if(t.bonus){
                rewardText(t.main,294,y+42,625,66,26,WHITE);
                line(294,y+117,919,y+117,'rgba(255,215,0,.40)',1.5);
                rewardText(t.bonus,294,y+127,625,46,19,GOLD);
            }else rewardText(t.main,294,y+43,625,height-56,t.major?26:24,WHITE);
            panel(951,cy-26,250,51,color,'#0B1935',false,16);
            text(t.current?'NIVEAU ACTUEL':t.claimed?'OBTENU':t.reached?'À RÉCUPÉRER':'VERROUILLÉ',1076,cy,17,color,'center',230);
            if(t.current&&t.claimed)text('RÉCOMPENSE OBTENUE',1076,cy+42,12,GREEN,'center',230);
            y+=height+gap;
        });
        text('PALIER MAJEUR TOUS LES 5 NIVEAUX',640,footerY,16,MUTED,'center');
    });
}
function arcadePresentation({spec,page,pages,games,rewards}){
    return render('arcade-presentation-'+(page+1)+'.png',1280,800,({ctx,text,wrap,panel,line,circle,bg,icon})=>{
        const color=spec.accent||GOLD;
        bg('#143EAC',spec.type==='game'?color:'#6B2E98');
        // One continuous ergonomic silhouette, instead of three overlapping
        // rounded shapes. The controls sit inside the body, not on its outline.
        function controller(x,y,scale=1){
            ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
            // Compact, asymmetric controller inspired by the reference silhouette.
            panel(-106,-112,62,28,'#537AB5','#0B1935',false,8);
            panel(44,-112,62,28,'#537AB5','#0B1935',false,8);
            ctx.beginPath();
            ctx.moveTo(-92,-94);
            ctx.quadraticCurveTo(-119,-94,-128,-69);
            ctx.bezierCurveTo(-145,-29,-151,15,-149,63);
            ctx.bezierCurveTo(-148,101,-137,115,-119,113);
            ctx.bezierCurveTo(-99,111,-87,82,-73,56);
            ctx.quadraticCurveTo(-66,43,-55,43);
            ctx.lineTo(55,43);
            ctx.quadraticCurveTo(66,43,73,56);
            ctx.bezierCurveTo(87,82,99,111,119,113);
            ctx.bezierCurveTo(137,115,148,101,149,63);
            ctx.bezierCurveTo(151,15,145,-29,128,-69);
            ctx.quadraticCurveTo(119,-94,92,-94);
            ctx.lineTo(-92,-94);
            ctx.closePath();
            const shell=ctx.createLinearGradient(0,-94,0,113);
            shell.addColorStop(0,'#284984');shell.addColorStop(1,'#0B1939');
            ctx.fillStyle=shell;ctx.fill();
            ctx.strokeStyle=GOLD;ctx.lineWidth=2.8;ctx.shadowColor=GOLD;ctx.shadowBlur=10;ctx.stroke();ctx.shadowBlur=0;
            line(-126,65,-119,91,'#355C90',3);line(126,65,119,91,'#355C90',3);
            // Offset sticks: top left and lower right; D-pad below the left stick.
            for(const [xx,yy] of [[-89,-36],[35,4]]){
                circle(xx,yy,27,'#0B1935','#5B83BF');
                circle(xx,yy,18,'#294B80','#91B5E4');
            }
            circle(-34,4,25,'#0B1935','#5276AF');
            panel(-53,-3,38,14,null,'#D6E4FC',false,3);
            panel(-41,-15,14,38,null,'#D6E4FC',false,3);
            for(const [xx,yy,c] of [[88,-56,'#FF88BE'],[109,-35,CYAN],[88,-14,GREEN],[67,-35,GOLD]])circle(xx,yy,9,'#122A50',c,true);
            panel(-38,-60,22,8,null,'#8EACDB',false,4);
            panel(16,-60,22,8,null,'#8EACDB',false,4);
            circle(0,-35,8,'#0B1935',GOLD,true);
            ctx.restore();
        }
        // Reserve a fixed rectangle for body text. Measure with the exact
        // LemonMilk font used by text(), and never centre over the heading.
        function bodyText(value,x,top,width,height,maxSize){
            const words=clean(value).split(' ').filter(Boolean);
            if(!words.length)return;
            let lines=[],size=maxSize;
            for(;size>=14;size--){
                ctx.font='bold '+size+'px "LemonMilk", "Sans"';
                lines=[];let current='';
                for(const word of words){
                    const candidate=current?current+' '+word:word;
                    if(current&&ctx.measureText(candidate).width>width){lines.push(current);current=word;}else current=candidate;
                }
                if(current)lines.push(current);
                if(lines.length*size*1.35<=height&&lines.every(l=>ctx.measureText(l).width<=width))break;
            }
            size=Math.max(14,size);
            const spacing=size*1.35;
            if(lines.length*spacing>height){text(clean(value),x,top+height/2,14,WHITE,'left',width);return;}
            const first=top+(height-lines.length*spacing)/2+spacing/2;
            lines.forEach((value,i)=>text(value,x,first+i*spacing,size,WHITE,'left',width));
        }
        function art(kind,x,y){
            if(kind==='cards'||kind==='ranking'||kind==='heart'){
                for(let i=0;i<3;i++){ctx.save();ctx.translate(x+(i-1)*106,y+Math.abs(i-1)*20);ctx.rotate((i-1)*.13);panel(-77,-112,154,224,[CYAN,color,GOLD][i],'#132B61',true,16);panel(-62,-95,124,133,null,'#1B407D',false,12);icon(kind==='heart'?'star':kind==='ranking'?'trophy':'quote',0,-30,65,[CYAN,color,GOLD][i]);text(kind==='heart'?['F','M','K'][i]:kind==='ranking'?String(i+1):'?',0,68,31,WHITE,'center');ctx.restore();}
            }else if(kind==='zoom'){
                panel(x-132,y-130,238,260,color,'#132B61',true);for(let i=0;i<3;i++)panel(x-100+i*22,y-94+i*22,135-i*22,135-i*22,'#456FAD','rgba(25,70,133,.4)',false,12);circle(x+40,y+8,78,'rgba(8,24,61,.65)',color,true);line(x+95,y+64,x+160,y+129,color,24,true);
            }else if(kind==='spy'){
                for(const [a,c] of [[-90,CYAN],[90,color]]){panel(x+a-68,y-100,136,200,c,'#102A60',true,16);icon('lock',x+a,y-20,65,c);text('?',x+a,y+60,42,WHITE,'center');}
            }else{circle(x,y,120,'#132B61',color,true);text('?',x,y-6,146,color,'center',220,true);for(const [a,b,c] of [[-120,90,GREEN],[125,90,'#FF879D']]){circle(x+a,y+b,36,'#10264F',c,true);text(a<0?'OUI':'NON',x+a,y+b,18,c,'center',65);}}
        }
        text('REGADEX ARCADE',54,49,20,GOLD,'left',1000,true);
        text(String(page+1).padStart(2,'0')+' / '+String(pages).padStart(2,'0'),1225,49,18,MUTED,'right',180);
        line(52,78,1228,78,'#426BA9',2);
        if(spec.type==='cover'){
            text('REGADEX',640,146,69,GOLD,'center',1160,true);text('ARCADE',640,232,99,WHITE,'center',1160,true);
            controller(640,382,.82);
            text('LES MINI-JEUX DU REGADEX',640,507,27,GOLD,'center',1120,true);
            games.forEach((g,i)=>{const x=52+(i%3)*397,y=540+Math.floor(i/3)*53;panel(x,y,382,44,'#4975B4','#102655',false,12);text(g,x+191,y+22,19,WHITE,'center',360);});
            text('TOUS LES JOURS À 21 H 30 • POINTS ET GEMMES À GAGNER',640,689,22,CYAN,'center',1160);
        }else if(spec.type==='game'){
            text(spec.title,54,143,54,GOLD,'left',1172,true);text(spec.subtitle,56,203,21,color,'left',1150,true);
            panel(52,241,430,436,color,'#0B1C46',true);art(spec.icon,267,437);
            panel(105,574,324,52,color,'#132B61',false,15);text(spec.min+' JOUEUR.EUSES MINIMUM',267,600,18,WHITE,'center',300);
            spec.lines.forEach((value,i)=>{const y=241+i*150,edge=i===2?GOLD:color;panel(508,y,720,136,edge,'#0C214B',i===2);circle(548,y+28,20,'#142C60',edge);text(i+1,548,y+28,19,edge,'center',36);text(['LE PRINCIPE','COMMENT JOUER','OBJECTIF'][i],584,y+26,18,edge);line(584,y+43,1198,y+43,'rgba(125,162,220,.25)',1);bodyText(value,584,y+54,614,70,23);});
        }else if(spec.type==='rewards'){
            text(spec.title,640,150,55,GOLD,'center',1170,true);text(spec.subtitle,640,209,22,CYAN,'center',1150);
            const cards=[...rewards.podium,{label:'PARTICIPATION ACTIVE',...rewards.participation}];
            cards.forEach((t,i)=>{const x=52+i*298,c=[GOLD,'#DCE9FC','#ED9C63',CYAN][i];panel(x,271,282,260,c,'#102550',true);icon(i===3?'check':'trophy',x+141,329,56,c);text(['1RE PLACE','2E PLACE','3E PLACE','PARTICIPATION'][i],x+141,386,19,c,'center',260,true);text(t.points+' PTS',x+141,435,39,WHITE,'center',260);text(t.gems?t.gems+' GEMME'+(t.gems>1?'S':''):'REGADEX',x+141,490,24,c,'center',260);});
            panel(52,558,1176,104,GOLD,'#142752',true);text('UNDERCOVER & DEVINE-CARTE',640,586,22,GOLD,'center',1120,true);text('VICTOIRE : '+rewards.win.points+' PTS + '+rewards.win.gems+' GEMMES • PARTICIPATION ACTIVE : '+rewards.participation.points+' PTS',640,628,22,WHITE,'center',1120);
            text('LES PARTIES DE TEST NE RAPPORTENT RIEN',640,699,17,MUTED,'center',1130);
        }else{
            text(spec.title,640,150,55,GOLD,'center',1170,true);text(spec.subtitle,640,209,24,CYAN,'center',1150,true);
            spec.lines.forEach((value,i)=>{const y=253+i*104;panel(70,y,1140,90,i===0?GOLD:color,'#102550',i===0);circle(123,y+45,27,'#18356B',i===0?GOLD:color,true);text(i+1,123,y+45,28,i===0?GOLD:color,'center',50);bodyText(value,177,y+13,1000,64,25);});
            text('HORAIRES HABITUELS : 21 H 30 – 22 H 45 • SOIRÉES EXCEPTIONNELLES POSSIBLES',640,699,18,MUTED,'center',1140);
        }
        line(52,731,1228,731,'#426BA9',2);
        text('REGAÏA • COLLECTIONNEZ, JOUEZ, PARTAGEZ',54,759,15,MUTED,'left',560);
        text('VISUEL NON GÉNÉRÉ PAR IA',770,759,14,MUTED,'center',310);
        for(let i=0;i<pages;i++)circle(1225-(pages-1-i)*18,759,5,i===page?GOLD:'#355789',null);
    });
}
function arcadeHub({data,name}){
    return render('jeux-arcade.png',1200,850,({text,panel,line,circle,bg,header,icon})=>{
        bg('#164CB4','#52268A');header('REGADEX ARCADE',name+' • LES MINI-JEUX DU REGADEX');
        const next=data.next,route=data.route,enabled=route!=='off';
        panel(46,164,1108,106,GOLD,'#102450',true);
        icon('clock',97,217,46,GOLD);
        text(next.active?'SESSION EN COURS':'PROCHAINE SESSION',151,189,19,GOLD,'left',680,true);
        text(data.ready?next.name:'CHARGEMENT DU PROGRAMME',151,231,32,WHITE,'left',680);
        text(next.label+' • 21 H 30 – '+next.end,1128,200,20,CYAN,'right',335);
        text(next.special?'SOIRÉE EXCEPTIONNELLE':'HEURE DE PARIS',1128,234,17,next.special?GOLD:MUTED,'right',335,next.special);
        const colors=['#BC8CFF','#FFAC60','#AE94FF','#65CFFF','#57E4BF','#FF88BE'];
        text('LES 6 MINI-JEUX',48,304,23,GOLD,'left',550,true);
        text('PROGRAMME DE LA SEMAINE',672,304,23,GOLD,'left',480,true);
        data.games.forEach((g,i)=>{
            const x=46+(i%2)*302,y=334+Math.floor(i/2)*126,c=colors[i],follow=data.selected.includes(g.key),on=enabled&&follow;
            panel(x,y,288,112,c,'#10234D',false,18);
            text(g.name,x+15,y+25,20,WHITE,'left',258);
            text(g.min+' JOUEUR.EUSES MIN.',x+15,y+55,15,MUTED,'left',258);
            circle(x+23,y+85,6,on?GREEN:'#778AA9');
            text(follow?(enabled?'ALERTES ACTIVÉES':'JEU SUIVI'):'NON SUIVI',x+38,y+85,15,on?GREEN:MUTED,'left',230);
        });
        panel(662,334,492,364,'#416BA9','#0B1D44',false,20);
        data.week.forEach((d,i)=>{
            const y=347+i*48,ink=d.today?GOLD:WHITE;
            if(d.today)panel(672,y,472,45,'#FFD700','#192D56',false,10);
            text(d.label,683,y+22,16,ink,'left',110);
            text(d.name,802,y+15,17,ink,'left',325);
            text('21 H 30 – '+d.end+(d.special?' • EXCEPTIONNEL':''),802,y+33,12,d.special?GOLD:MUTED,'left',325);
            if(i<6&&!d.today)line(680,y+46,1136,y+46,'#29436F',1);
        });
        panel(46,720,1108,84,enabled?GREEN:'#647D9F','#0C224A',enabled);
        icon('chat',92,762,39,enabled?GREEN:MUTED);
        text('MES NOTIFICATIONS',131,747,18,MUTED,'left',440);
        text(route==='channel'?'DANS LE SALON':route==='dm'?'EN MESSAGE PRIVÉ':'DÉSACTIVÉES',131,775,25,enabled?GREEN:WHITE,'left',500);
        text(data.selected.length+' / '+data.games.length+' JEUX SUIVIS',1127,762,24,WHITE,'right',470);
        text('MODIFIEZ VOS ALERTES AVEC LES BOUTONS ET LE MENU SOUS LE CANVAS',600,826,14,MUTED,'center',1120);
    });
}
module.exports={profile,ranking,pomodoro,weather,ladder,arcadePresentation,arcadeHub};
