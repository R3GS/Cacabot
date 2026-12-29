'use strict';
const WINDOW=5*60*1000;
const STATES=[
 {name:'PARFAIT',color:'#62E6B0',score:100},
 {name:'BON',color:'#62DFFF',score:80},
 {name:'MOYEN',color:'#FFD700',score:60},
 {name:'NUL',color:'#FFA264',score:35},
 {name:'CRITIQUE',color:'#FF6685',score:10}
];
function createRecentMetrics({clock=Date.now,window=WINDOW,capacity=1024}={}){
 const groups=new Map();
 function record(key,value){
  if(!Number.isFinite(value)||value<0)return;
  const category=key.startsWith('ack:')?'ack':key.startsWith('error:')?key:['loop','render:queue','render:work','backup:success','backup:remote-success','backup:total','unacknowledged'].includes(key)?key:null;
  if(!category)return;
  const now=clock(),a=groups.get(category)||[];
  a.push({at:now,value});while(a.length&&(a[0].at<now-window||a.length>capacity))a.shift();
  groups.set(category,a);
 }
 function snapshot(){const now=clock(),out={};for(const [key,a] of groups){while(a.length&&a[0].at<now-window)a.shift();if(!a.length){groups.delete(key);continue;}const values=a.map(x=>x.value).sort((a,b)=>a-b);out[key]={count:a.length,p95:values[Math.ceil(values.length*.95)-1],last:a[a.length-1].at};}return out;}
 return {record,snapshot};
}
function severity(v,limits){return v==null?null:limits.reduce((n,x)=>n+(v>=x?1:0),0);}
function assessHealth({recent={},render={},backup={},lastSaved=null,interactions=0,rss=0,uptime=0,loopNow=null,now=Date.now()}={}){
 const value=k=>recent[k]?.p95??null,count=k=>recent[k]?.count||0;
 const errors=count('error:interaction')+count('error:expired-interaction')+count('error:backup');
 const expired=count('error:expired-interaction'),backupErrors=count('error:backup');
 const remoteError=recent['error:backup-remote'];
 const remoteFailed=!!remoteError&&(!recent['backup:remote-success']||remoteError.last>=recent['backup:remote-success'].last);
 const loop=Math.max(loopNow??-1,value('loop')??-1);
 const age=lastSaved?Math.max(0,Math.floor((now-new Date(lastSaved).getTime())/60000)):null;
 const backupFailed=backupErrors>0&&(!recent['backup:success']||recent['error:backup'].last>=recent['backup:success'].last);
 const ack=value('ack'),queue=value('render:queue'),work=value('render:work');
 const rows=[
 {label:'Réactivité des boutons',value:ack==null?'Pas de mesure':Math.round(ack)+' ms',level:severity(ack,[500,1000,2000,2800]),hint:'Les boutons mettent du temps à répondre.'},
 {label:'Fluidité générale',value:loop<0?'Pas de mesure':Math.round(loop)+' ms',level:severity(loop<0?null:loop,[45,100,250,750]),hint:'Cacabot a du mal à traiter plusieurs actions.'},
 {label:'Génération des canvas',value:(render.queued||0)+' en attente',level:Math.max(severity(render.queued||0,[2,5,12,25]),severity(queue,[1000,3000,8000,20000])??0),hint:'Les images attendent leur tour.'},
 {label:'Sauvegardes',value:backupFailed?'Échec récent':remoteFailed?'Export Discord différé':backup.running?'En cours':age==null?'Non observée':'Il y a '+age+' min',level:backupFailed?3:remoteFailed?2:Math.max(severity(backup.waiting||0,[3,10,25,60]),severity(age,[45,60,90,120])??0),hint:'Vérifie les sauvegardes et les permissions du salon JSON.'},
 {label:'Erreurs récentes',value:String(errors),level:severity(errors,[1,3,7,15]),hint:'Des actions ont échoué récemment.'}
 ];
 const observed=ack!=null||loop>=0||errors>0||backup.running||age!=null||render.running||render.queued;
 const level=Math.max(0,...rows.map(r=>r.level??0));
 const warming=uptime<30||!observed;
 return {rows,level,state:STATES[level],warming,score:warming?null:STATES[level].score,errors,expired,backupErrors,duplicates:count('error:duplicate')+count('error:duplicate-alert')+count('error:duplicate-replay')+count('error:duplicate-busy'),unacknowledged:count('unacknowledged'),ackCount:count('ack'),interactions,rss,uptime,render:{running:render.running||0,queued:render.queued||0},backup:{running:!!backup.running,waiting:backup.waiting||0},age,work,queue,advice:rows.filter(r=>r.level>=2).map(r=>r.hint)};
}
const PHRASES=[
 ["Tout roule, même la Roulette. Pour une fois.","Je suis une machine de guerre, mais avec des gemmes.","Le processeur a pris son café.","Même mes boutons ont le sourire.","Aucun drame à signaler, quel ennui.","Je tourne comme une horloge suisse.","Le JSON est zen, moi aussi.","Pas un pixel de travers.","Le serveur peut dormir tranquille.","Je suis dans mon ère de productivité.","Aujourd’hui, je mérite une Full Art.","La RAM et moi sommes en paix.","Mon talent est presque indécent.","Je fonctionne, c’est historique.","Les bugs sont partis en vacances.","Le canvas a mis son plus beau costume.","Tout va bien, ne touchez à rien.","J’ai même le temps de faire semblant de travailler.","La machine est huilée, sans huile.","Epsys peut enfin boire son café."],
 ["Quelques courbatures, mais rien de dramatique.","Je gère, promis.","Ça roule avec deux petites bosses.","Le processeur soupire mais il travaille.","Un petit ralentissement, pas de panique.","Je tiens debout sans béquilles.","La journée est bien remplie.","Le canvas fait son jogging.","Rien qui mérite un conseil de guerre.","J’ai connu des lundis pires.","Un peu de sport pour la RAM.","Le bot est de bonne humeur.","Je suis à deux doigts de la perfection.","Je fais de mon mieux et ça se voit.","La Roulette peut attendre son tour.","Une petite pause café serait bienvenue.","Ça bosse dans les coulisses.","Je ne suis pas un TGV, mais presque.","La situation est sous contrôle.","Pas besoin de me réanimer."],
 ["Je commence à comprendre le concept de burnout.","Ça bouchonne un peu dans les coulisses.","J’ai besoin d’un petit café.","Le processeur demande une pause syndicale.","Les canvas font la queue au guichet.","Je respire, mais un peu fort.","Le bot commence à chauffer.","Je fais plusieurs choses à la fois, mal.","Les boutons prennent leur temps.","On dirait un lundi matin.","Je suis en mode économie d’énergie mentale.","La RAM fait les gros yeux.","Je réclame une chaise ergonomique.","Le sprint se transforme en randonnée.","Pas idéal, mais je suis encore là.","Ça rame sans bateau.","Le trafic est un peu dense.","Je suis à deux doigts de demander des congés.","Le moteur tousse un peu.","On va éviter les acrobaties."],
 ["Visiblement, mon processeur est en CDD.","Je commence à regretter mes choix de vie.","Les canvas sont en grève.","On est plus proches du tracteur que du TGV.","Ça sent le café froid.","Mon cerveau est en chargement.","Le bot fait du surplace.","Je tourne avec la grâce d’un parpaing.","La RAM a demandé un entretien.","J’ai besoin d’un peu de répit.","Les boutons ont raté leur bus.","Le serveur fait des bruits imaginaires.","Je ne suis pas payé assez pour ça.","Le trafic est digne du périphérique.","Quelqu’un a vu ma fluidité ?","Je suis officiellement à la traîne.","Les tâches se marchent dessus.","Le moteur a perdu son enthousiasme.","La productivité a quitté le salon.","Le diagnostic n’est pas très sexy."],
 ["Epsys, viens chercher ton bot, il fait n’importe quoi.","Je crois que le café ne suffira pas.","Le processeur a posé sa démission.","Cacabot est actuellement en PLS.","La situation mérite un vrai diagnostic.","Même une God Pack ne me sauverait pas.","Le tableau de bord a des sueurs froides.","Je réclame une intervention technique.","Les boutons crient à l’aide.","Je suis en train de réinventer la lenteur.","Le serveur traverse une petite crise existentielle.","Quelqu’un a le numéro du mécanicien ?","Le moteur demande grâce.","Je suis à court de métaphores optimistes.","Ce n’est plus un ralentissement, c’est un embouteillage.","Le bot a besoin d’attention.","La fête est finie pour les performances.","On va lire les erreurs ensemble.","Le diagnostic vient de devenir sérieux.","Mon plan de carrière prend un mauvais tournant."]
];
function phrase(level,random=Math.random){const a=PHRASES[level]||PHRASES[0];return a[Math.min(a.length-1,Math.max(0,Math.floor(random()*a.length)))];}
module.exports={createRecentMetrics,assessHealth,phrase,STATES,WINDOW};
