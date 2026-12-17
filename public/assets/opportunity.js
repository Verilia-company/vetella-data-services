import {readLocal} from './contributor-state.js';
export const reservations=()=>readLocal('reservations',[]);
export const preliminary=t=>!!t?.stage && t.stage!=='Confirmed';
export const places=t=>Math.min(t.peopleCap||Infinity,t.deliveryCap||Infinity);
export const scaleFor=t=>t.currency==='USD'?100:1;
export const hasBonus=t=>t?.earlyBonus!==false;
export const payPending=t=>!!t?.payPending;
export function bonus(t){
 if(!hasBonus(t))return 0;
 const scale=scaleFor(t);
 return Math.floor((Math.round(t.reward*scale)+5)/10)/scale;
}
export function payTerms(t,email){
 if(!t.pilotOf && !(t.stage==='Confirmed' && reservations().some(r=>r.task===t.id && r.email===email)))
   return {reward:t.reward??0};
 const scale=scaleFor(t),earlyBonus=bonus(t);
 return {baseReward:t.reward,earlyBonus,reward:Math.round((t.reward+earlyBonus)*scale)/scale};
}
