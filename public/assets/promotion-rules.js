export const slots={overview:'Dashboard',tasks:'Task list',detail:'Task details',learning:'My learning',referrals:'Referrals',profile:'Profile',earnings:'Earnings',submissions:'Submissions',certificates:'Certificates',catalogue:'Course catalogue',completion:'After completion',home:'Homepage',services:'Services',contributors:'Contributor introduction',community:'Chat list pin'};
export const texts={headline:80,cta:26,interest:50,country:60,experience:40};
export function campaign(input){
  const {slot,start='',end='',limit='1'}=input;
  if(!['auto','off','all',...Object.keys(slots)].includes(slot))throw Error('Choose a promotion placement.');
  for(const date of [start,end]){
    if(date && (typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error('Check campaign dates.');
  }
  if(start&&end&&end<start)throw Error('End date must follow the start date.');
  if(!['1','3','5'].includes(limit))throw Error('Choose a daily limit.');
  const result={slot,start,end,limit:Number(limit)};
  if(input.art){
    if(typeof input.art!=='string'||input.art.length>8200||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(input.art))throw Error('Choose a smaller promotion image.');
    result.art=input.art;
  }
  for(const [key,max] of Object.entries(texts)){
    const value=input[key]??'';
    if(typeof value!=='string'||value.length>max)throw Error('Check '+key);
    result[key]=value.trim();
  }
  return result;
}
const tokens=s=>(String(s||'').toLowerCase().match(/[a-z]{3,}/g)||[]).filter(w=>!['and','the','for','data','with','your','services'].includes(w));
export function chooseCourse(list,ctx){
  const {slot,person={},required=[],related='',exclude=[],day}=ctx;
  if(!Object.hasOwn(slots,slot))return;
  const skills=[person.skill,...(person.skillRows||[]).map(r=>r.name)].filter(Boolean);
  const interests=tokens(skills.join(' '));
  const match=(words,topic)=>words.filter(w=>topic.includes(w)).length;
  let best;
  for(const c of list){
    if(!c.published||c.draftOnly||c.complete||c.pending||exclude.includes(c.id))continue;
    const p=c.promotion||{slot:'auto'};
    if(slot==='community'&&p.slot!=='community')continue;
    const needed=required.includes(c.id);
    const featured=p.slot==='all'||p.slot===slot;
    if(!needed){
      if(!featured&&p.slot!=='auto')continue;
      if(p.start&&day<p.start||p.end&&day>p.end)continue;
      if(p.country&&p.country!==person.country||p.experience&&p.experience!==person.experience||p.interest&&!skills.includes(p.interest))continue;
    }
    const topic=tokens([c.id,c.title,c.category,c.summary].join(' '));
    const relevance=match(tokens(related),topic), affinity=match(interests,topic);
    if(!needed&&!featured&&(['detail','services','submissions'].includes(slot))&&!relevance)continue;
    const score=needed?10000:Math.min(30,relevance*6)+Math.min(20,affinity*4)+(featured?100:0)+(c.retry?10:0)+(c.started&&slot!=='completion'&&slot!=='referrals'?35:0)+
      (slot==='referrals'&&c.price?60:0)+(c.id==='foundations'?1:0);
    if(!best||score>best.score)best={course:c,score,needed,featured:featured&&!needed,affinity,relevance};
  }
  return best;
}
