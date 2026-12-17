'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {shouldAbortPending}=require('../booster-delivery');
test('pending opening without a saved session is uncommitted even if a card was displayed',()=>assert.equal(shouldAbortPending({pendingBoosterAnimations:{a:{userId:'1'}}},'a'),true));
test('committed session must not be aborted by a stale pending marker',()=>assert.equal(shouldAbortPending({pendingBoosterAnimations:{a:{}},savedBoosterSessions:{a:{}}},'a'),false));
test('unrelated or newly absent marker cannot abort a panel',()=>assert.equal(shouldAbortPending({},'a'),false));
