'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const B=require('../devine-bots.js');
const catalog=Array.from({length:60},(_,i)=>({id:'c'+i,name:(i%2?'Alpha ':'Beta ')+i,baseName:(i%2?'Alpha ':'Beta ')+i,category:i%2?'Personnages':'Items',rarity:['Commune','Rare','Épique','Légendaire'][i%4],setNumber:i<30?1:2,numCode:String(i+1)}));
const bank=B.questionBank(catalog);
test('MJ: toutes les questions générées correspondent aux métadonnées',()=>{
    for(const card of catalog)for(const p of bank){
        const v=p.test(card);
        assert.equal(B.answerQuestion(p.text,card,catalog,bank),v===true?'yes':v===false?'no':'retry',p.text);
    }
});
test('MJ: formulations naturelles, inconnues et ambiguïtés',()=>{
    for(const [q,want] of [['Est-ce un personnage ?','no'],['La carte est-elle commune ?','yes'],['Est-ce que la carte est rare ?','no'],['Est-ce une carte du premier set ?','yes'],['Est-ce que son nom commence par B ?','yes'],['Est-ce que son nom contient Beta ?','yes'],['Elle est rare ou épique ?','retry'],['Est-ce que son nom est drôle ?','retry']])
        assert.equal(B.answerQuestion(q,catalog[0],catalog,bank),want,q);
});
test('Enquêteur: déduction, absence de questions répétées et propositions cohérentes',()=>{
    for(const target of catalog){
        const log=[],attempted=new Set();let left=15,found=false;
        for(let i=0;i<40;i++){
            const move=B.chooseMove(catalog,log,attempted,left,n=>n-1,bank);
            if(move.kind==='question'){
                assert.ok(!log.some(q=>q.question===move.text));
                const answer=B.answerQuestion(move.text,target,catalog,bank);
                assert.notEqual(answer,'retry');
                log.push({question:move.text,answer:answer==='yes'?'Oui':'Non'});left--;
                assert.ok(B.narrowCandidates(catalog,log,attempted,bank).candidates.some(c=>c.id===target.id));
            }else if(move.kind==='guess'){
                assert.ok(!attempted.has(move.card.id));attempted.add(move.card.id);
                if(move.card.id===target.id){found=true;break;}
            }else break;
        }
        assert.ok(found,target.id);
    }
});
test('Enquêteur: indices contradictoires et questions à reformuler',()=>{
    const log=[{question:'La carte est-elle Commune ?',answer:'Oui'},{question:'La carte est-elle Commune ?',answer:'Non'},{question:'La carte est-elle Rare ?',answer:'À reformuler'}];
    const {candidates}=B.narrowCandidates(catalog,log,new Set(),bank);
    assert.ok(candidates.length>0);
    assert.ok(candidates.every(c=>c.rarity==='Commune'));
});
