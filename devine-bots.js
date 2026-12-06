'use strict';

// Moteur déterministe de Devine-carte. Les enquêteurs ne reçoivent jamais la carte secrète.
const key = value => String(value ?? '').replace(/œ/gi,'oe').replace(/æ/gi,'ae')
    .normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const name = card => key(card.name || card.baseName);
const names = card => [key(card.name),key(card.baseName)].filter(Boolean);
const number = card => /^\d+$/.test(String(card.numCode)) ? Number(card.numCode) : null;
const letters = card => name(card).replace(/ /g,'');
const RARITIES = {'commune':'commune','commun':'commune','rare':'rare','epique':'epique','legendaire':'legendaire','full art':'full art','fullart':'full art','negative':'negative','negatif':'negative','secrete':'secrete','secret':'secrete'};
const rarityRank = ['commune','rare','epique','legendaire','full art','negative','secrete'];
const aliasCategory = v => ({personnage:'personnages',item:'items',objet:'items',objets:'items'})[v] || v;
const simple = (id,test) => ({id,test});
const article = v => v.replace(/^(?:un|une|le|la|les|l|des|du|de la|de l)\s+/,'');
const between = (lo,hi) => simple('number:between:'+lo+':'+hi,c=>number(c)!==null&&number(c)>=lo&&number(c)<=hi);
function numeric(op,n){
    return simple('number:'+op+':'+n,c=>{
        const v=number(c);if(v===null)return null;
        return op==='gt'?v>n:op==='lt'?v<n:op==='ge'?v>=n:op==='le'?v<=n:v===n;
    });
}
function parseQuestion(raw,catalog=[]){
    let q=key(raw);
    if(!q||/\b(?:ou|et|sauf|ni|mais)\b/.test(q))return null;
    // Accepter les formulations françaises usuelles ; jamais de Oui/Non inventé.
    const negative=/\b(?:pas|jamais)\b/.test(q);
    if(negative){
        if(!/\bpas\b/.test(q)||/\bjamais\b/.test(q))return null;
        q=q.replace(/\b(?:n|ne)\s+(?=(?:est|a|contient|commence|finit|appartient|fait|possede)\b)/g,'').replace(/\bpas\b/g,'').replace(/\s+/g,' ').trim();
    }
    const original=q;
    q=q.replace(/^(?:est ce que |est ce qu |est ce |s agit il de |s agit il d |c est |ce serait )+/,'');
    q=q.replace(/^(?:c est |il s agit de |il s agit d )+/,'');
    q=q.replace(/^(?:la carte|cette carte|elle|il)\s+/,'');
    q=q.replace(/^(?:est elle |est il |est |appartient elle |appartient il |appartient |fait elle partie |fait partie |vient elle |vient |provient elle |provient )/,'');
    q=q.replace(/^(?:une carte |un personnage de |un item de )/,'').replace(/^est ce que /,'');
    let p=null,m;
    const r=article(q.replace(/^(?:de rarete|d une rarete|de niveau|de la rarete|de rarete de)\s+/,''));
    if(RARITIES[r])p=simple('rarity:'+RARITIES[r],c=>key(c.rarity)===RARITIES[r]);
    if(!p&&(m=q.match(/^(?:de |du |dans le |dans |issu[e]? du |provient du |vient du )?(?:set|serie|extension)\s*(1|2|3|4|5|6|7|8|9|10)$/)))p=simple('set:'+m[1],c=>Number(c.setNumber)===Number(m[1]));
    if(!p&&(m=q.match(/^(?:de |du |dans le |dans )?(premier|deuxieme|second|troisieme)\s+set$/))) {
        const n={premier:1,deuxieme:2,second:2,troisieme:3}[m[1]];p=simple('set:'+n,c=>Number(c.setNumber)===n);
    }
    if(!p&&(m=q.match(/^(?:de |du |dans le |dans )?set\s+(?:numero\s+)?(\d+)$/)))p=simple('set:'+m[1],c=>Number(c.setNumber)===Number(m[1]));
    if(!p){
        const cat=aliasCategory(article(q.replace(/^(?:de la categorie|dans la categorie|categorie|de categorie|a la categorie|de type|un type)\s+/,'')));
        const known=new Set(['personnages','items',...catalog.map(c=>key(c.category))]);
        if(known.has(cat))p=simple('category:'+cat,c=>aliasCategory(key(c.category))===cat);
    }
    if(!p){
        const n=original.replace(/^(?:est ce que |est ce qu |est ce |la carte |cette carte |elle |il )+/,'')
            .replace(/^(?:son |le |la )?/,'').replace(/^(?:numero|num|n)\s+/,'')
            .replace(/^(?:est il |est |vaut |a |fait )/,'');
        if(/\b(?:numero|num|n)\b/.test(original)){
            if((m=n.match(/^(?:superieur a|plus (?:grand|eleve) que|au dessus de|plus de)\s+(\d+)$/)))p=numeric('gt',+m[1]);
            else if((m=n.match(/^(?:inferieur a|plus petit que|en dessous de|moins de)\s+(\d+)$/)))p=numeric('lt',+m[1]);
            else if((m=n.match(/^(?:superieur ou egal a|au moins)\s+(\d+)$/)))p=numeric('ge',+m[1]);
            else if((m=n.match(/^(?:inferieur ou egal a|au maximum)\s+(\d+)$/)))p=numeric('le',+m[1]);
            else if((m=n.match(/^(?:egal a |le )?(\d+)$/)))p=numeric('eq',+m[1]);
            else if(n==='pair'||n==='impair')p=simple('number:'+n,c=>number(c)===null?null:number(c)%2===(n==='pair'?0:1));
        }
    }
    if(!p&&/\b(?:nom|titre)\b/.test(original)){
        const n=original.replace(/^(?:est ce que |est ce qu |est ce |la carte |cette carte |elle |il )+/,'')
            .replace(/^(?:son|le|sont|dans son)\s+(?:nom|titre)\s+/,'')
            .replace(/^(?:a t il |a t elle |a |est il |est )/,'');
        if((m=n.match(/^commence(?: t il)? par\s+(.+)$/)))p=simple('name:start:'+m[1],c=>name(c).startsWith(m[1]));
        else if((m=n.match(/^(?:finit|se termine)(?: t il)? par\s+(.+)$/)))p=simple('name:end:'+m[1],c=>name(c).endsWith(m[1]));
        else if((m=n.match(/^contient(?: il)?\s+(?:la lettre |le mot |les lettres )?(.+)$/))){
            const v=m[1];
            if(v==='un chiffre'||v==='des chiffres')p=simple('name:digit',c=>/\d/.test(name(c)));
            else if(/^(?:plusieurs|deux|trois|quatre|cinq|un seul|un|1|2|3|4|5) mots?$/.test(v)){
                const count={'plusieurs':2,'deux':2,'trois':3,'quatre':4,'cinq':5,'un seul':1,'un':1}[v.replace(/ mots?$/,'')]||Number(v.split(' ')[0]);
                p=simple('words:'+(v.startsWith('plusieurs')?'many':count),c=>v.startsWith('plusieurs')?name(c).split(' ').length>1:name(c).split(' ').length===count);
            }else if(v.length<=40&&!/\b(?:lettres|mots|chiffres|caracteres)\b/.test(v))p=simple('name:contains:'+v,c=>name(c).includes(v));
        }else if((m=n.match(/^(?:fait|comporte|contient)\s+(\d+)\s+(?:lettres|caracteres)$/)))p=simple('letters:'+m[1],c=>letters(c).length===+m[1]);
        else if((m=n.match(/^(?:a|comporte|fait|contient)\s+(\d+)\s+mots?$/)))p=simple('words:'+m[1],c=>name(c).split(' ').length===+m[1]);
        else if(n==='contient plusieurs mots'||n==='contient il plusieurs mots')p=simple('words:many',c=>name(c).split(' ').length>1);
        else if(n==='contient un chiffre'||n==='contient des chiffres')p=simple('name:digit',c=>/\d/.test(name(c)));
    }
    if(!p){
        const v=article(q);
        if(catalog.some(c=>names(c).some(n=>article(n)===v)))p=simple('exact:'+v,c=>names(c).some(n=>article(n)===v));
    }
    if(!p)return null;
    if(negative)return simple('not:'+p.id,c=>{const v=p.test(c);return v===null?null:!v});
    return p;
}
function questionBank(catalog){
    const bank=[];
    const add=(text,p)=>bank.push({text,...p});
    for(const n of [...new Set(catalog.map(c=>Number(c.setNumber)))].filter(Number.isFinite).sort((a,b)=>a-b))
        add('La carte vient-elle du Set '+n+' ?',simple('set:'+n,c=>Number(c.setNumber)===n));
    for(const v of [...new Set(catalog.map(c=>c.rarity))].filter(Boolean))
        add('La carte est-elle '+v+' ?',simple('rarity:'+key(v),c=>key(c.rarity)===key(v)));
    for(const v of [...new Set(catalog.map(c=>c.category))].filter(Boolean))
        add('La carte appartient-elle à la catégorie '+v+' ?',simple('category:'+aliasCategory(key(v)),c=>aliasCategory(key(c.category))===aliasCategory(key(v))));
    const nums=[...new Set(catalog.map(number).filter(v=>v!==null))].sort((a,b)=>a-b);
    for(const n of nums)if(n!==nums.at(-1))add('Son numéro est-il supérieur à '+n+' ?',numeric('gt',n));
    add('Son numéro est-il pair ?',simple('number:pair',c=>number(c)===null?null:number(c)%2===0));
    add('Le nom contient-il plusieurs mots ?',simple('words:many',c=>name(c).split(' ').length>1));
    for(const v of [...new Set(catalog.map(c=>name(c)[0]))].filter(Boolean))
        add('Le nom commence-t-il par '+v.toUpperCase()+' ?',simple('name:start:'+v,c=>name(c).startsWith(v)));
    return bank;
}
// Les questions générées sont reconnues exactement, y compris les catégories inhabituelles.
function findQuestion(raw,catalog,bank=questionBank(catalog)){
    const q=key(raw);
    return bank.find(p=>key(p.text)===q)||parseQuestion(raw,catalog);
}
function answerQuestion(raw,card,catalog,bank){
    const p=findQuestion(raw,catalog,bank);
    if(!p)return 'retry';
    const value=p.test(card);
    return value===true?'yes':value===false?'no':'retry';
}
function narrowCandidates(catalog,log=[],attempted=new Set(),bank=questionBank(catalog)){
    let candidates=[...catalog],asked=new Set(),constraints=[];
    for(const item of log){
        const p=findQuestion(item.question,catalog,bank);
        if(!p)continue;
        asked.add(p.id);
        if(item.answer!=='Oui'&&item.answer!=='Non')continue;
        constraints.push({p,yes:item.answer==='Oui'});
    }
    for(const {p,yes} of constraints){
        const filtered=candidates.filter(c=>{const v=p.test(c);return v===null||v===yes});
        // Un humain peut se tromper : ignorer une contradiction plutôt que lire la carte secrète.
        if(filtered.length)candidates=filtered;
    }
    const untried=candidates.filter(c=>!attempted.has(c.id));
    return {candidates:untried,asked};
}
function chooseMove(catalog,log,attempted,left,randomInt,bank=questionBank(catalog),final=false){
    const {candidates,asked}=narrowCandidates(catalog,log,attempted,bank);
    if(!candidates.length)return {kind:'pass'};
    if(final||left<=0||candidates.length<=1)return {kind:'guess',card:candidates[randomInt(candidates.length)]};
    const options=[];
    for(const p of bank){
        if(asked.has(p.id))continue;
        let yes=0,no=0;
        for(const c of candidates){const v=p.test(c);if(v===true)yes++;else if(v===false)no++;}
        if(!yes||!no)continue;
        // Réduction attendue : privilégier les questions qui divisent le groupe en deux.
        const score=2*yes*no/candidates.length;
        options.push({p,score});
    }
    options.sort((a,b)=>b.score-a.score);
    // Avec peu de candidats, tenter sa chance plutôt que monopoliser tous les tours.
    if(candidates.length<=3&&randomInt(3)===0)return {kind:'guess',card:candidates[randomInt(candidates.length)]};
    if(!options.length)return {kind:'guess',card:candidates[randomInt(candidates.length)]};
    const best=options.filter(o=>o.score>=options[0].score*.92).slice(0,8);
    return {kind:'question',text:best[randomInt(best.length)].p.text};
}
module.exports={key,parseQuestion,questionBank,answerQuestion,narrowCandidates,chooseMove};
