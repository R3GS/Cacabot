'use strict';
const SHORT_LABELS=Object.freeze({
    open_boosters:'Ouvrir boosters',pull_rare:'Cartes Rares',pull_epic:'Cartes Épiques',
    recycle:'Recycler doublons',pull_holo:'Cartes Holos',market_buy:'Achats marché',
    roulette:'Lancer Roulette',minigame:'Mini-jeux',messages:'Messages envoyés',new_cards:'Nouvelles cartes'
});

function questProgressBar(progress,target,length=5){
    const ratio=target>0?Math.max(0,Math.min(1,progress/target)):0;
    const filled=Math.floor(ratio*length);
    return '▰'.repeat(filled)+'▱'.repeat(length-filled);
}

function questSectionField(name,value,separated=true){
    return separated
        ? {name:'──────────────────────────',value:'**'+name+'**\n'+value,inline:false}
        : {name,value,inline:false};
}

function personalQuestFields(quests,nextResetTs){
    const fields=[];
    for(const [kind,title,reset] of [
        ['daily','📅 Quêtes quotidiennes','Renouvellement à minuit'],
        ['weekly','🗓️ Quêtes hebdomadaires','Renouvellement <t:'+nextResetTs+':R>']
    ]){
        const items=quests[kind].items;
        fields.push(questSectionField(title+' · '+items.filter(t=>t.claimed).length+'/'+items.length,'-# '+reset,kind==='weekly'));
        for(const t of items){
            const name=(t.claimed?'✅ ':'')+(SHORT_LABELS[t.type]||t.label);
            const progress=t.progress||0;
            fields.push({
                name,
                value:'`'+questProgressBar(progress,t.target)+'`  **'+progress+'/'+t.target+'**\n-# +'+t.reward+' pts '+(t.claimed?'obtenus':'à gagner'),
                inline:true
            });
        }
    }
    return fields;
}
module.exports={personalQuestFields,questProgressBar,questSectionField};
