// Course sponsorship test. Shared by the server (rules and pricing) and the checkout page (display).
export const sponsorTest='academy-sponsor-v1';
export const sponsorArms=['choose','name','half'];
export const sponsorArmLabels={choose:'Choose an amount',name:'Name your amount',half:'50% sponsorship'};
// Only assigned prices above this amount offer sponsorship. No sponsored price goes below the floor,
// so a sponsored learner never pays less than the lowest price in the price test.
export const sponsorThreshold=10000;
export const sponsorFloor=5000;
export const offerHours=24;
export const retryDays=30;
const hour=3600e3,day=24*hour;

export const choiceAmounts=list=>[5000,7500,10000].filter(amount=>amount<list);
export const halfAmount=list=>Math.max(sponsorFloor,Math.round(list/2/500)*500);
export const offerWindow=created=>new Date(Date.parse(created)+offerHours*hour).toISOString();

export function latestSponsorship(rows,email,course){
  let latest;
  for(const row of rows)if(row.email===email && row.course===course && (!latest || row.created>latest.created))latest=row;
  return latest;
}

// none: may request · offered: waiting for the learner's choice · accepted: sponsored price applies
// used: an order holds the sponsored price · expired: wait until retry before asking again
// Orders that ended without payment free the sponsorship, like a cancellation.
export const closed=['cancelled','expired'];
export function sponsorshipState(record,{orders=[],now=Date.now()}={}){
  if(!record)return {status:'none'};
  const retry=Date.parse(record.created)+retryDays*day;
  if(orders.some(o=>o.sponsorship===record.id && !closed.includes(o.status)))
    return now<retry?{status:'used',record,retry}:{status:'none',record};
  const expires=Date.parse(record.expires);
  if(now<expires)return {status:record.amount?'accepted':'offered',record,expires};
  return now<retry?{status:'expired',record,retry}:{status:'none',record};
}

export const sponsorable=course=>Boolean(course?.experiment) && (course.listPrice??course.price)>sponsorThreshold;
