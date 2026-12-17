'use strict';
class BoundedCache extends Map {
 constructor(maxEntries,maxWeight=Infinity,weight=()=>1){super();this.maxEntries=maxEntries;this.maxWeight=maxWeight;this.weight=weight;this.totalWeight=0;}
 get(key){if(!super.has(key))return undefined;const value=super.get(key);super.delete(key);super.set(key,value);return value;}
 delete(key){if(!super.has(key))return false;this.totalWeight-=this.weight(super.get(key));return super.delete(key);}
 clear(){super.clear();this.totalWeight=0;}
 set(key,value){this.delete(key);const cost=this.weight(value);if(!Number.isFinite(cost)||cost<0||cost>this.maxWeight)return this;super.set(key,value);this.totalWeight+=cost;while(this.size>this.maxEntries||this.totalWeight>this.maxWeight)this.delete(this.keys().next().value);return this;}
}
module.exports={BoundedCache};
