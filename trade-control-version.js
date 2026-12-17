'use strict';
function validTradeControl(trade,parts,messageId,ephemeral){
 const sub=parts[2],version=String(trade.tradeCount||0);
 if(['uok','ucancel'].includes(sub))return Boolean(trade.unfairConfirm?.nonce&&parts[4]===version&&parts[5]===trade.unfairConfirm.nonce);
 const publicActions=['add','rem','pts','lock','cancel','clear'];
 if(publicActions.includes(sub)&&!ephemeral)return Boolean(trade.statusMessageId&&messageId===trade.statusMessageId&&(parts[4]===version||parts[4]===undefined));
 const index={addpage:7,addmiss:6,addset:6,addsel:7,rem:4,remsel:4,addback:4,done:4,search:4,modal:4,ptsmodal:4}[sub];
 return index!==undefined&&parts[index]===version;
}
module.exports={validTradeControl};
