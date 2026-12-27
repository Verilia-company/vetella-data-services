// Direct messages live outside the workspace snapshot. Only the two participants
// can read a thread. The member can reply only after an administrator opens it.
const denied=()=>{throw Object.assign(Error('This private conversation is unavailable.'),{status:403})};
export function direct({user,data},rows,input,send=false){
 if(!user||user.paused||!['admin','contributor','client'].includes(user.role))denied();
 const admin=user.role==='admin';
 const history=rows.filter(([kind,,,m])=>kind==='directMessage'&&(admin?m.staff:m.member)===user.email)
   .map(r=>r[3]).sort((a,b)=>a.date.localeCompare(b.date));
 const people=data['vetella-test-profiles'];
 const label=m=>admin?people.find(p=>p.email===m.member)?.name||m.member:m.staffName;
 if(!send&&!input.thread&&!input.member){
   const latest=new Map();
   for(const m of history)latest.set(m.thread,{thread:m.thread,name:label(m),date:m.date,...(admin?{member:m.member}:{})});
   return {result:{threads:[...latest.values()].reverse()}};
 }
 const first=input.thread?history.find(m=>m.thread===input.thread):
   admin&&input.member?history.find(m=>m.member===input.member):null;
 if(!first&&(input.thread||!admin))denied();
 const member=first?.member??input.member,staff=first?.staff??user.email;
 const person=people.find(p=>p.email===member);
 if(!person||staff===member||!['client','contributor'].includes(person.role)||data['vetella-paused-users'].includes(member))denied();
 const thread=first?.thread??crypto.randomUUID(),messages=history.filter(m=>m.thread===thread);
 let writes=[];
 if(send){
   const text=typeof input.text==='string'?input.text.trim():'';
   if(!text||text.length>2000)throw Error('Write a message of up to 2,000 characters.');
   if(!/^[a-f0-9-]{36}$/.test(String(input.requestId)))throw Error('Refresh the chat and retry.');
   const mine=messages.filter(m=>m.admin===admin);
   if(!mine.some(m=>m.requestId===input.requestId)){
     if(mine.filter(m=>Date.parse(m.date)>Date.now()-60000).length>=10)throw Error('Please wait a minute before sending more messages.');
     const date=new Date().toISOString(),id=crypto.randomUUID(),email=admin?member:staff;
     const message={id,thread,member,staff,admin,text,date,requestId:input.requestId,staffName:admin?user.name||'Vetella admin':first.staffName};
     messages.push(message);
     const notice={id:crypto.randomUUID(),email,tab:'profile',recordKind:'direct',recordId:id,date,...(!admin?{member}:{}),
       title:'New private message',detail:'Open Vetella to read and reply.',link:'/workspace/notifications?item='+thread};
     writes=[['directMessage',id,member,message],['notification',notice.id,email,notice]];
   }
 }
 return {writes,result:{name:admin?person.name||member:first.staffName,thread:messages.length?thread:null,
   ...(admin?{member}:{}),messages:messages.map(m=>({id:m.id,mine:m.admin===admin,text:m.text,date:m.date}))}};
}
