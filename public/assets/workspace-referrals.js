import {readLocal} from './contributor-state.js';
import {byTaskCurrency,minorAmount,taskCurrency,taskMoney} from './task-terms.js';
import {dateLabel,esc,hidden,link,listing,status,submit,tabPath} from './workspace-ui.js';

const allRewards=()=>readLocal('referralRewards',[]);
const total=rows=>rows.reduce((sum,row)=>sum+minorAmount(row.reward),0)/100;

export function referralBalances(rows=allRewards()){
  if(!rows.length)return '';
  return byTaskCurrency(rows).map(([currency,group])=>'<div class="summary-strip">'+
    '<div><span>Referral rewards due · '+currency+'</span><strong>'+taskMoney(total(group.filter(row=>!row.paidAt)),currency)+'</strong></div>'+
    '<div><span>Referral rewards paid · '+currency+'</span><strong>'+taskMoney(total(group.filter(row=>row.paidAt)),currency)+'</strong></div></div>').join('');
}
function rewardList(rows,admin) {
  return listing(rows.map(row=>({
    id:row.id,search:[row.title,row.name,admin?row.referrer:''].join(' '),state:row.paidAt?'Paid':'Due',html:
    '<div class="row-top"><div><h3>'+esc(row.title)+'</h3><p>'+esc(row.name)+(admin?' · '+esc(row.referrer):'')+'</p></div>'+status(row.paidAt?'Paid':'Due')+'</div>'+
    '<p>'+taskMoney(row.reward,taskCurrency(row))+' · '+dateLabel(row.paidAt??row.date)+'</p>'+
    (admin && !row.paidAt?'<details><summary>Record referral payout</summary><p>Confirm the referrer has received this reward.</p>'+
      '<form data-form="referral-payout">'+hidden('id',row.id)+submit('Record completed payout')+'</form></details>':'')
  })),{title:'referral rewards',filters:['Due','Paid'],emptyTitle:'No referral rewards yet',emptyText:'Rewards appear after referred work is approved.'});
}
export function referralView(admin=false){
  const rewards=allRewards();
  const grouped=new Map();
  for(const row of rewards){
    if(!grouped.has(row.referral))grouped.set(row.referral,[]);
    grouped.get(row.referral).push(row);
  }
  const referrals=readLocal('referrals',[]);
  const header=admin?'':'<p>Invite a new contributor from an open paid task. You earn 10% of their reward for each approved submission on that task.</p>'+
    '<div class="work-toolbar">'+link(tabPath('tasks'),'Browse paid tasks')+'</div>';
  const rows=referrals.map(row=>{
    const amounts=grouped.get(row.id)??[];
    return {id:row.id,search:[row.title,row.name,admin?row.referrer:''].join(' '),state:row.status,html:
      '<div class="row-top"><div><h3>'+esc(row.name)+'</h3><p>'+esc(row.title)+(admin?' · '+esc(row.referrer):'')+'</p></div>'+status(row.status)+'</div>'+
      '<p>'+row.submitted+' submitted · '+row.approved+' approved · Joined '+dateLabel(row.joinedAt)+'</p>'+
      (amounts.length?'<p>Earned '+byTaskCurrency(amounts).map(([currency,group])=>taskMoney(total(group),currency)).join(' · ')+'</p>':'')};
  });
  return header+referralBalances(rewards)+'<h2>Referral activity</h2>'+listing(rows,{title:'referrals',
    filters:['Signed up','Application pending','Eligible to start','Application declined','Started','Under review','Revision requested','Approved'],
    emptyTitle:'No referrals yet',emptyText:admin?'New accounts attributed to task links will appear here.':'Share an invite link from a paid task to make your first referral.'})+
    '<h2>Reward history</h2>'+rewardList(rewards,admin);
}

export function showReferralLink(button,path) {
  const field=button.parentElement.querySelector('[data-referral-link]');
  const text=field.querySelector('input');
  const url=new URL(path,location.origin).href;
  text.value=url;
  field.hidden=false;
  text.focus();
  text.select();
  if(navigator.clipboard?.writeText){
    return navigator.clipboard.writeText(url).then(()=>true,()=>false);
  }
  return Promise.resolve(false);
}
