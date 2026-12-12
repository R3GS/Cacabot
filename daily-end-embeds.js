'use strict';
const names={motus:'Motus regaïen',rebus:'Rébus regaïen',pendu:'Pendu regaïen'};
const footer='!jeux • Horaires, statistiques et notifications';
const count=(n,s,plural=s+'s')=>n+' '+(n===1?s:plural);
function rewardText(points,gems){return [points?count(points,'point')+' RegaDex':null,gems?count(gems,'gemme'):null].filter(Boolean).join(' · ')||'Aucune récompense distribuée';}
function resultFields({rounds=[],solution,participants,points,gems,next,roundOnly=false,solutionLabel='Solutions'}){
 const fields=[];
 const list=rounds.filter(r=>r?.mot).map(r=>'Manche '+r.manche+' : **'+r.mot+'**');
 if(!roundOnly&&list.length)fields.push({name:'📝 '+solutionLabel,value:list.join('\n').slice(0,1024),inline:false});
 else if(solution&&!roundOnly)fields.push({name:'📝 Solution',value:'**'+solution+'**',inline:false});
 if(Number.isFinite(participants))fields.push({name:'👥 Participation',value:count(participants,'participant.e','participant.e.s'),inline:true});
 if(Number.isFinite(points)||Number.isFinite(gems))fields.push({name:'🎁 Récompenses',value:rewardText(points||0,gems||0),inline:true});
 if(next)fields.push({name:roundOnly?'⏳ Suite':'🕒 Prochain rendez-vous',value:next,inline:false});
 return fields;
}
function nextLabel(game,hour){return game==='motus'?(Number(hour)===10?'Ce soir à **19h00**':'Demain à **10h00**'):game==='rebus'?'Demain à **15h00**':'Demain à **21h00**';}
module.exports={names,footer,rewardText,resultFields,nextLabel};
