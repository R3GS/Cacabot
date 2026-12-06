'use strict';
const key=v=>String(v||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const dict=new Map();
function group(names,words){for(const name of names.split('|')){const k=key(name);dict.set(k,[...new Set([...(dict.get(k)||[]),...words.split(' ')])]);}}
group("Sonic.exe|Missingno|Ben Drowned|Gaster|Herobrine|Uboa|Lavanville|Sanic|Petscop|MyHouse.wad","jeu bug pixels écran anomalie mystère fichier secret glitch légende code étrange");
group("Cacabot|PipiBot|Erreurs de code de Cacabot|Modération","discord serveur commande message script erreur automatique salon administration notification robot");
group("Jax (Maid Dress)|Maid Dress|Jax|Pomni|Caine","costume spectacle cirque personnage dessin animation scène uniforme absurde violet");
group("Hatsune Miku|Kasane Teto|Kasane Pearto|THÉA|Poppy|The Living Tombstone","musique chanson concert voix synthèse rythme scène artiste album mélodie virtuel");
group("Feldup|Farod|JDG|Gros JDG|Siphano|Squeezie Prime 2015|Epsys|Evil Epsys|Pepys|Compte abandonné d'Epsys|Cravate d'Epsys|Lunettes de Pepys|Piscine de jus de Feldup","vidéo internet communauté caméra montage humour chaîne écran souvenir créateur commentaire");
group("Jeff the Killer|Laughing Jack|Slenderman|8 Pages de Slender|Sirenhead|Cthulhu|Candle Cove|Don't Hug Me I'm Scared|Bendy|Huggy Wuggy|Sonic.exe","horreur peur nuit silhouette forêt cauchemar histoire obscurité créature inquiétant fiction");
group("Adobe Flash Player|You Are An Idiot|Faux PNG|Erreur 404|Internet Explorer|Captcha impossible","ordinateur navigateur écran fichier erreur site logiciel clic fenêtre chargement réseau");
group("Monika|Natsuki|Sayori|Yuri|KinitoPET","jeu dialogue virtuel écran personnage histoire logiciel secret sourire texte");
group("67|Quoicoubeh","mème blague viral internet son absurde phrase humour tendance vidéo répétition");
group("Bonnie|Chica|Springtrap|Circus Baby|Funtime Foxy|Foxy|Freddy Fazbear|Golden Freddy|Puppet|Balloon Boy|Purple Guy","animatronique nuit pizzeria robot jeu horreur scène métal mascotte caméra costume");
group("SCP-035|SCP-049|SCP-096|SCP-173","fondation anomalie confinement cellule objet danger expérience dossier créature secret");
group("Jean-Luc Mélenchon|David Guiraud|Emmanuel Macron|Gabriel Attal|Marine Le Pen|Philippe Poutou|Jordan Bardella|Éric Zemmour|Meeting de Jean-Luc Mélenchon","politique élection discours parti débat télévision France campagne président député public");
group("Sponsorisation Cyberghost VPN|Sponsorisation NordVPN","publicité internet sécurité connexion abonnement réseau sponsor confidentialité vidéo tunnel");
group("Reddit|rplace","internet communauté pixels forum image collectif publication vote toile écran");
group("Grumpy Cat|Maxwell Cat|Oiia Cat|Nyan Cat","chat animal mème internet poils vidéo moustaches félin viral boucle");
group("Enderman|Herobrine","minecraft blocs jeu survie nuit personnage monde pixels apparition");
group("Jamy Gourmaud|Baldi","éducation école professeur sciences apprentissage tableau leçon explication classe");
group("Pâtes de la hess|Plateau du Crous","repas nourriture assiette étudiant cantine faim budget cuisine déjeuner");
group("Révolte lycéenne|Mai 68|Gilets Jaunes","manifestation foule protestation rue revendication police France pancarte mouvement");
group("RER B|Châtelet - Les Halles","transport train station quai Paris trajet métro retard correspondance souterrain voyageurs");
group("Sainte Monster|Monster Blanche","boisson canette énergie caféine fraîcheur sucre liquide goût consommable");
group("Un pneu|Un autre pneu","roue gomme voiture route caoutchouc pression véhicule rond usure garage");
const specific=[
["RER B","rail rame banlieue circulation vitesse conducteur"],["Châtelet - Les Halles","gare escalier couloir passage centre foule"],["Monster Blanche","blanc agrumes aluminium zéro citron"],["Sainte Monster","rituel bénédiction sacré prière messe"],["Jax (Maid Dress)","tablier dentelle domestique nœud"],["Maid Dress","robe ménage tissu dentelle tablier"],["Jax","lapin sarcasme oreilles malice"],["Pomni","bouffon panique chapeau rouge"],["Caine","dents présentateur maître"],["Missingno","corruption inventaire cartouche"],["Ben Drowned","masque noyade cartouche"],["Gaster","science fragments vide"],["Herobrine","yeux mine apparition"],["Enderman","téléportation yeux portail"],["Slenderman","costume pages arbres"],["8 Pages de Slender","papier collecte forêt"],["Freddy Fazbear","ours micro chapeau"],["Golden Freddy","ours jaune apparition"],["Bonnie","lapin guitare violet"],["Chica","poulet pizza bavoir"],["Foxy","renard pirate crochet"],["Funtime Foxy","renard rose spectacle"],["Springtrap","lapin ressorts pourriture"],["Circus Baby","clown rouge glace"],["Puppet","marionnette masque rayures"],["Balloon Boy","ballon hélice rire"],["Purple Guy","violet meurtre silhouette"],["SCP-035","masque théâtre possession"],["SCP-049","médecin peste remède"],["SCP-096","visage cri regard"],["SCP-173","statue béton clignement"],["Hatsune Miku","turquoise couettes hologramme"],["Kasane Teto","rouge baguette spirales"],["Kasane Pearto","poire fruit parodie"],["Monika","présidente club clavier"],["Sayori","soleil ruban amie"],["Natsuki","manga cupcakes rose"],["Yuri","lecture poésie couteau"],["KinitoPET","axolotl assistant bureau"],["JDG","grenier lunettes rétro"],["Gros JDG","ancien rétro humour"],["Feldup","mystères findings musique"],["Farod","gaming réaction vidéo"],["Siphano","minecraft aventure cubes"],["Squeezie Prime 2015","gaming nostalgie montage"],["Epsys","cravate montage regaia"],["Evil Epsys","double inverse maléfique"],["Pepys","lunettes communauté"],["Cravate d'Epsys","tissu col nœud"],["Lunettes de Pepys","monture verre vision"],["Compte abandonné d'Epsys","ancien connexion compte"],["Piscine de jus de Feldup","liquide bassin baignade"],["Cacabot","robot roulette collection"],["PipiBot","robot commande humour"],["Erreurs de code de Cacabot","bug ligne crash"],["Modération","règles sanction équipe"],["Grumpy Cat","grincheux visage"],["Maxwell Cat","rotation noir danse"],["Oiia Cat","rotation chant boucle"],["Nyan Cat","arcenciel pâtisserie espace"],["Internet Explorer","ancien navigateur lent"],["Erreur 404","introuvable page adresse"],["Captcha impossible","images vérification humain"],["Faux PNG","damier transparence format"],["Adobe Flash Player","animation plugin obsolète"],["You Are An Idiot","fenêtres rire virus"],["Pâtes de la hess","pâtes sauce casserole"],["Plateau du Crous","plateau cantine portions"]
];
for(const [n,w] of specific)group(n,w);
function vocab(card){return [...new Set([...(dict.get(key(card?.name))||dict.get(key(card?.baseName))||[]),...(card?.category==='Personnages'?['personnage','figure','visage','présence','identité']:['objet','forme','détail','matière','image'])])];}
function allowed(word,card,used=[],distance=(a,b)=>a===b?0:99){const k=key(word);return !!k&&!/\s/u.test(word)&&k!==key(card?.name)&&k!==key(card?.baseName)&&!used.some(e=>distance(e.key,k)<=1);}
function related(card,word){const k=key(word);const vs=vocab(card).map(key);return vs.includes(k)?1:vs.some(v=>v.length>3&&k.length>3&&(v.startsWith(k)||k.startsWith(v)))?.65:0;}
function chooseWord(card,used,publicWords,style,randomInt,distance){
 const candidates=vocab(card).filter(w=>allowed(w,card,used,distance));
 const publicKeys=publicWords.map(key);
 const scored=candidates.map((w,i)=>({w,score:(style==='Moka'?i/candidates.length:1-i/candidates.length)+publicKeys.filter(k=>k===key(w)).length*.3+randomInt(100)/170}));
 scored.sort((a,b)=>b.score-a.score);return scored[0]?.w||null;
}
function chooseVote(card,history,targets,style,randomInt,allowContinue=true){
 if(!targets.length)return null;
 const scores=targets.map(id=>{const words=history.filter(e=>e.id===id).map(e=>e.word);const known=words.reduce((n,w)=>n+related(card,w),0);return {id,s:words.length?(1-known/words.length):.4};});
 scores.sort((a,b)=>b.s-a.s);
 const top=scores[0].s;
 if(allowContinue&&top<.35&&randomInt(4)===0)return null;
 const near=scores.filter(e=>e.s>=top-(style==='Pixel'?.08:.18));
 return near[randomInt(near.length)].id;
}
function leaders(votes,eligible){const tally=new Map();for(const id of votes.values())if(id&&eligible.has(id))tally.set(id,(tally.get(id)||0)+1);const sorted=[...tally].sort((a,b)=>b[1]-a[1]);const max=sorted[0]?.[1]||0;const top=sorted.filter(x=>x[1]===max).map(x=>x[0]);const cutoff=sorted[1]?.[1]||0;return {tally,max,top,runoff:cutoff?sorted.filter(x=>x[1]>=cutoff).map(x=>x[0]):top};}
module.exports={key,vocab,allowed,chooseWord,chooseVote,leaders,related};
