// Whole points. Only cash actually received earns a paid-course award.
export const pointValue = 100;
export const freePoints = 25;
export const referralPercent = 20;
export const paymentPerPoint = pointValue * 100 / referralPercent;
export const paidPoints = amount => Math.floor(amount / paymentPerPoint);
export const paidReferralCopy = 'Get 1 point worth UGX '+pointValue+' for every full UGX '+paymentPerPoint+' paid after discounts and points.';
export const coursePoints = price => Math.ceil(price / pointValue);

export function wallet(email, rewards, orders) {
  let earned=0, spent=0, reserved=0;
  for(const r of rewards) if(r.referrer===email && r.status==='Earned') earned+=r.points;
  for(const o of orders) if(o.email===email && o.points){
    if(o.status==='pending') reserved+=o.points;
    if(o.status==='paid') spent+=o.points;
  }
  const net=earned-spent-reserved;
  return {earned,spent,reserved,available:Math.max(0,net),reversed:Math.max(0,-net)};
}
