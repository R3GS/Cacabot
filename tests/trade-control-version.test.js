'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validTradeControl}=require('../trade-control-version');
const trade={tradeCount:2,statusMessageId:'new',unfairConfirm:{nonce:'fresh'}};
const check=(id,msg='new',ephemeral=true)=>validTradeControl(trade,id.split(':'),msg,ephemeral);
test('old private menus cannot change a new trade',()=>{for(const id of ['tcg:tr:rem:t:1','tcg:tr:remsel:t','tcg:tr:ptsmodal:t:1','tcg:tr:addpage:t:0:0:0:1','tcg:tr:addsel:t:0:0:0:1','tcg:tr:search:t:1:0:0:0'])assert.equal(check(id),false);assert.equal(check('tcg:tr:addsel:t:0:0:0:2'),true);});
test('public controls only work from current status message',()=>{assert.equal(check('tcg:tr:lock:t','old',false),false);assert.equal(check('tcg:tr:lock:t','new',false),true);assert.equal(check('tcg:tr:lock:t:1','new',false),false);});
test('double confirmation belongs to current confirmation round',()=>{assert.equal(check('tcg:tr:uok:t:2:old'),false);assert.equal(check('tcg:tr:uok:t:2:fresh'),true);});
