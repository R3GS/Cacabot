const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../secret-pantheon');
test('Canvas PNG : 1080x720 et flex sans cadre rectangulaire',async()=>{
  const {createCanvas,loadImage}=require('canvas');
  const src=createCanvas(90,80),ctx=src.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(10,12,16,30);ctx.fillRect(26,35,18,7);
  const buf=src.toBuffer();
  const png=await S.renderCard(buf),img=await loadImage(png);assert.equal(img.width,1080);assert.equal(img.height,720);
  const flex=await loadImage(await S.renderCard(buf,'flex'));const out=createCanvas(314,414),outCtx=out.getContext('2d');outCtx.drawImage(flex,0,0);
  assert.equal(outCtx.getImageData(0,0,1,1).data[3],0);
  assert.equal(outCtx.getImageData(270,60,1,1).data[3],0);
});
