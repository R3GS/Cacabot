'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const P=require('../regadex315.js');
const user=()=>({cards:{},inventory:{},points:0,gems:20});
test('fidélité : 365 jours, paliers de cinq jours et récompenses non cumulables',()=>{
 const u=user();
 for(let i=1;i<=365;i++){
  const d=new Date(Date.UTC(2026,0,i)),day=d.toISOString().slice(0,10),before=u.inventory.booster||0,pointsBefore=u.points;
  const expected=[5,10,15,15,15,15,15,15,20,20,20,20,20,20,150][(i-1)%15];
  P.fidelity(u,day,d.getTime(),[{id:'2-S1',name:'Secrète'}]);
  assert.equal(u.points-pointsBefore,expected);
  assert.equal((u.inventory.booster||0)-before,i%30===0?3:i%5===0?1:0);
  P.fidelity(u,day,d.getTime(),[]);
  assert.equal(u.points-pointsBefore,expected);
  assert.equal((u.inventory.booster||0)-before,i%30===0?3:i%5===0?1:0);
  if(i===30){assert.equal(u.points,750);assert.equal(u.inventory.booster,8);}
 }
 assert.equal(u.cards['2-S1'],1);
});
test('fidélité : restauration unique sans rétroactivité',()=>{
 const u=user(),now=Date.UTC(2026,11,4);
 P.fidelity(u,'2026-12-01',now-3*86400000,[]);
 P.fidelity(u,'2026-12-04',now,[]);
 assert.equal(u.points,5);assert.ok(u.progress315.fidelity.pauseUntil);
 assert.equal(P.resolvePause(u,'2026-12-04',now,true),null);
 assert.equal(u.gems,0);assert.ok(P.resolvePause(u,'2026-12-04',now,true));
 P.fidelity(u,'2026-12-05',now+86400000,[]);
 assert.equal(u.points,15);assert.equal(u.progress315.fidelity.day,2);
});
test('découvertes : inventaire historique, variantes et récompense unique',()=>{
 const u=user(),base={id:'2-3',setNumber:2,name:'Freddy',category:'Personnages',rarity:'Rare'};
 const holo={...base,id:'2-300',name:'Freddy Holo',isHolo:true,baseCounterpartId:'2-3'};
 const fa={...base,id:'2-301',name:'Freddy Full Art',rarity:'Full Art'};
 const neg={...fa,id:'2-Ø1',name:'Freddy Full Art Négative',rarity:'Négative',isNegative:true};
 const catalog=[base,holo,fa,neg],lookup=id=>catalog.find(c=>c.id===id);
 u.cards[base.id]=1;P.ensure(u);
 assert.equal(P.acquire(u,[base],lookup,'booster').points,0);
 assert.equal(P.acquire(u,[holo],lookup,'booster').points,2);
 assert.equal(P.acquire(u,[fa],lookup,'trade').points,0);
 P.acquire(u,[neg],lookup,'market');P.acquire(u,[base],lookup,'booster');
 assert.equal(u.progress315.collections.freddy.cards[base.id],neg.id);
 assert.equal(P.acquire(u,[holo],lookup,'booster').points,0);
});
test('quêtes : récompense automatique unique, changement de journée et de semaine',()=>{
 const u=user(),p=P.ensure(u);
 p.quests.daily={key:'2026-12-04',items:[{type:'messages',target:2,reward:10,progress:0,claimed:false}]};
 p.quests.weekly={key:'2026-11-30',items:[]};
 const progress=()=>P.progress(u,'123',[{type:'messages',amount:2}],'2026-12-04','2026-11-30');
 assert.equal(progress().points,10);assert.equal(progress().points,0);
 const q=P.ensureQuests(u,'123','2026-12-05','2026-11-30');assert.equal(q.daily.items.length,3);assert.equal(q.weekly.items.length,0);
 assert.equal(P.ensureQuests(u,'123','2026-12-07','2026-12-07').weekly.items.length,3);
});
test('échanges et Battle Pass : plafond quotidien, nouveau jour, registre des paliers',()=>{
 const u=user();
 for(let i=0;i<3;i++)assert.equal(P.tradeReward(u,'2026-12-04',5),true);
 assert.equal(P.tradeReward(u,'2026-12-04',5),false);
 assert.equal(P.tradeReward(u,'2026-12-05',5),true);
 assert.equal(P.battlePassReward(u,'2026-12',10),50);
 assert.equal(P.battlePassReward(u,'2026-12',10),0);
 assert.equal(u.inventory.booster,1);
});
test('wishlist : le retrait et le nouvel ajout réinitialisent les alertes',()=>{
 const u=user();u.wishlist=['1-1'];P.syncWishlist(u)['1-1'].duplicateNotified=true;
 u.wishlist=[];P.syncWishlist(u);u.wishlist=['1-1'];
 assert.equal(P.syncWishlist(u)['1-1'].duplicateNotified,undefined);
});
