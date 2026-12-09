'use strict';
const {createHash}=require('node:crypto');
const {REBUS_FILMS,REBUS_JEUX,REBUS_SERIES,REBUS_ANIMES,REBUS_MUSIQUE,REBUS_GEOGRAPHIE,REBUS_PERSONNAGES}=require('./rebus-catalogue.js');
const REBUS_THEMES=Object.freeze([
    {id:'films',nom:'🎬 Films',pool:REBUS_FILMS,couleur:0xe67e22},
    {id:'jeux',nom:'🎮 Jeux Vidéo',pool:REBUS_JEUX,couleur:0x2ecc71},
    {id:'series',nom:'📺 Séries TV',pool:REBUS_SERIES,couleur:0x3498db},
    {id:'animes',nom:'⛩️ Animés & Mangas',pool:REBUS_ANIMES,couleur:0xe91e63},
    {id:'musique',nom:'🎵 Musique',pool:REBUS_MUSIQUE,couleur:0x9b59b6},
    {id:'geographie',nom:'🌍 Pays & Villes',pool:REBUS_GEOGRAPHIE,couleur:0x16a085},
    {id:'personnages',nom:'👤 Personnages fictifs',pool:REBUS_PERSONNAGES,couleur:0xf1c40f}
]);
function parisDateKey(){const parts=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('');}
function getRebusThemeDuJour(dateKey=parisDateKey()){
    const raw=String(dateKey).replace(/-/g,'');
    if(!/^\d{8}$/.test(raw))throw new Error('Date Rébus invalide');
    const date=new Date(Date.UTC(+raw.slice(0,4),+raw.slice(4,6)-1,+raw.slice(6,8)));
    if(date.toISOString().slice(0,10).replace(/-/g,'')!==raw)throw new Error('Date Rébus invalide');
    const weekday=(date.getUTCDay()+6)%7;
    date.setUTCDate(date.getUTCDate()-weekday);
    const monday=date.toISOString().slice(0,10);
    // Stable pseudo-random weekly permutation, independent of process restarts.
    const order=REBUS_THEMES.map(theme=>({theme,key:createHash('sha256').update('regai-a-rebus-week-v1:'+monday+':'+theme.id).digest('hex')})).sort((a,b)=>a.key.localeCompare(b.key));
    return order[weekday].theme;
}
module.exports={REBUS_THEMES,getRebusThemeDuJour};
