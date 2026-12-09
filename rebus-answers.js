'use strict';
// Rebus answer validation: explicit synonyms, meaningful abbreviations and bounded typos.
const STOP=new Set('le la les l un une des du de d au aux a an the of to and et en in on for pour sur dans par avec with from no'.split(' '));
function tokens(value){return String(value??'').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/œ/g,'oe').replace(/æ/g,'ae').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean);}
function compact(value){return tokens(value).join('');}
function significant(value){return tokens(value).filter(t=>!STOP.has(t));}
function distance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i),older=null;for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++){let v=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]!==b[j-1]?1:0));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,older[j-2]+1);row.push(v);}older=prev;prev=row;}return prev[b.length];}
function meaningful(value){return significant(value).join('');}
function matchRebus(item,guess){
    if(!Array.isArray(item)||typeof guess!=='string'||guess.length>180||/^\s*[!\/]/.test(guess))return false;
    const raw=compact(guess),g=meaningful(guess),gt=significant(guess);
    if(!raw)return false;
    for(const answer of item.slice(1)){
        const full=compact(answer),key=meaningful(answer),at=significant(answer);
        if(raw===full||g&&g===key)return true;
        if(!g||!key)continue;
        // Don't confuse numbered sequels or standalone numbers.
        const numbers=x=>x.match(/\d+/g)?.join(',')||'';
        if(numbers(g)!==numbers(key)&&numbers(g))continue;
        if(at.length>=3&&gt.length>=2&&gt.length<at.length&&g.length>=8){
            let i=0;for(const word of at)if(word===gt[i])i++;
            if(i===gt.length&&gt.length>=Math.ceil(at.length/2))return true;
        }
        // Common title abbreviations with a substantial, contiguous part of the title.
        if(at.length>=3&&gt.length>=2&&g.length>=9&&at.join(' ').includes(gt.join(' '))&&gt.length>=Math.ceil(at.length/2))return true;
        // One typo from six characters, two for long titles; short aliases remain exact.
        const limit=key.length>=13?2:key.length>=6?1:0;
        if(limit&&g.length>=5&&Math.abs(g.length-key.length)<=limit&&numbers(g)===numbers(key)&&distance(g,key)<=limit)return true;
    }
    return false;
}
module.exports={matchRebus};
