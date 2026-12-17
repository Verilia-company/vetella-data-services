import {taskOrigin} from './referrals.mjs';
import {countries} from '../public/assets/profile-options.js';
import {readLocal,getSession,writeLocal} from '../public/assets/contributor-state.js';

export const staffRecord=()=>readLocal('staffProfiles',[]).find(r=>r.email===getSession().email);
export function saveStaff(patch){
  const {email,name}=getSession();
  writeLocal('staffProfiles',[{email,name,...staffRecord(),...patch},...readLocal('staffProfiles',[]).filter(r=>r.email!==email)]);
}
export function editStaff(i,name){
  const details={name,jobTitle:staffRecord()?.jobTitle||''};
  for(const [field,max] of Object.entries({jobTitle:100,phone:35,department:80,responsibilities:600,bio:750,country:80,location:120})){
    if(i[field]===undefined)continue;
    if(typeof i[field]!=='string'||i[field].trim().length>max)throw Error('Check the length of your profile fields.');
    details[field]=i[field].trim();
  }
  if(details.country&&!Object.hasOwn(countries,details.country))throw Error('Choose a country from the list.');
  if(details.phone&&!/^\+?[\d ().-]{6,35}$/.test(details.phone))throw Error('Check your phone number.');
  for(const [key,max] of [['photo',52000],['signature',75000]]){
    if(i[key]===undefined)continue;
    if(typeof i[key]!=='string'||i[key].length>max||i[key]&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(i[key]))throw Error('Use a smaller image.');
    details[key]=i[key];
  }
  if(i.muted!==undefined){
    if(!Array.isArray(i.muted)||i.muted.length>5||i.muted.some(x=>!['tasks','reviews','assessments','projects','orders'].includes(x)))throw Error('Check notification preferences.');
    details.muted=[...new Set(i.muted)];
  }
  saveStaff(details);
}
export function independentReview(action,id){
  const {email}=getSession();
  const target=new Map([
    ['review','vetella-task-submissions'],['payout','vetella-task-submissions'],
    ['confirm-payment','vetella-course-orders'],['refund','vetella-course-orders'],
    ['assign-assessment','vetella-competency-reviews-v1'],['grade-assessment','vetella-competency-reviews-v1'],
    ['screen','taskEligibility'],['referral-payout','referralRewards'],['track-review','trackSamples']
  ]).get(action);
  if(!target)return;
  const row=readLocal(target,[]).find(item=>item.id===id);
  const beneficiary=row&&(
    ['screen','review','payout'].includes(action)&&taskOrigin(row.email,row.task)?.referrer===email||
    ['confirm-payment','refund'].includes(action)&&readLocal('courseInvites',[]).some(r=>r.order===id&&r.referrer===email)
  );
  if(row?.email===email||row?.referrer===email||beneficiary)throw Error('Another administrator must review this record.');
}
