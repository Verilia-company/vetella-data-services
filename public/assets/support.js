import {bindDraft} from './tab-drafts.js';
const bound=new WeakSet();
export function bindSupport(form,send,email){
  if(!form||bound.has(form))return;
  bound.add(form);
  bindDraft(form,['support',email||'public']);
  const fields=form.querySelector('fieldset'),button=form.querySelector('[type=submit]');
  const status=form.querySelector('[role=status]'),another=form.querySelector('[data-another]');
  button.disabled=false;
  another.onclick=()=>{
    fields.hidden=false;
    another.hidden=true;
    status.textContent='';
    form.elements.topic.focus();
  };
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(fields.disabled||fields.hidden)return;
    const {topic,email,subject,details}=Object.fromEntries(new FormData(form));
    if(subject.trim().length<3||details.trim().length<10){
      status.textContent='Enter a subject of at least 3 characters and details of at least 10 characters.';
      status.focus();return;
    }
    fields.disabled=true;
    status.textContent='Sending…';
    try{
      const result=await send('enquiry',{organisation:'Support · '+subject.trim(),email:email.trim(),service:topic,scope:details.trim(),timeline:''});
      if(!result?.id)throw Error();
      form.reset();
      fields.hidden=true;
      another.hidden=false;
      status.textContent='Request received. Your reference is '+result.id.slice(0,8).toUpperCase()+'.';
    }catch{
      status.textContent='We couldn’t confirm your request. Your details are still here. Try again or email info@vetella.tech.';
    }finally{fields.disabled=false;status.focus()}
  });
}
