const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../secret-pantheon');
test('Canvas PNG : format adaptatif et flex sans cadre rectangulaire',async()=>{
  const {createCanvas,loadImage}=require('canvas');
  const src=createCanvas(90,80),ctx=src.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(10,12,16,30);ctx.fillRect(26,35,18,7);
  const buf=src.toBuffer();
  const png=await S.renderCard(buf),img=await loadImage(png);assert.equal(img.width,40);assert.equal(img.height,35);
  const flex=await loadImage(await S.renderCard(buf,'flex'));const out=createCanvas(314,414),outCtx=out.getContext('2d');outCtx.drawImage(flex,0,0);
  assert.equal(outCtx.getImageData(0,0,1,1).data[3],0);
  assert.equal(outCtx.getImageData(270,60,1,1).data[3],0);
});

test('PNG portrait 750×1050 : marge 8 %, centrage des pixels visibles et alpha faible conservé',async()=>{
 const {createCanvas,loadImage}=require('canvas');
 const src=createCanvas(800,1100),ctx=src.getContext('2d');
 ctx.fillStyle='#ff0000';ctx.fillRect(10,20,750,1050);
 const img=await loadImage(await S.renderCard(src.toBuffer()));
 assert.equal(img.width,870);assert.equal(img.height,1218);
 const out=createCanvas(img.width,img.height),c=out.getContext('2d');c.drawImage(img,0,0);
 for(const [x,y] of [[60,84],[809,1133]])assert.deepEqual([...c.getImageData(x,y,1,1).data],[255,0,0,255]);
 for(const [x,y] of [[59,84],[810,1133],[60,83],[809,1134]])assert.notDeepEqual([...c.getImageData(x,y,1,1).data],[255,0,0,255]);
});
