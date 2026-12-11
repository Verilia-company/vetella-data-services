const refreshButton='<button type="button" class="button compact-action" data-chat-refresh title="Refresh messages" aria-label="Refresh messages"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 3v6h-6M3 21v-6h6M21 9a9 9 0 0 0-17-1m-1 7a9 9 0 0 0 17 1"/></svg></button>';
import {api} from './workspace-cloud.js';
import {esc,option,submit} from './workspace-ui.js';

export function discussionMarkup(task,admin,open=false) {
  return '<details class="task-discussion" data-discussion="'+esc(task.id)+'" '+(open?'open':'')+'>'+
    '<summary>'+(task.projectId?'Project discussion':'Task discussion')+'</summary>'+
    '<div class="discussion-body"><p data-chat-status aria-live="polite"></p>'+
    '<div data-chat-page>'+refreshButton+'</div><ol class="discussion-messages" data-chat-feed></ol>'+
    '<form data-chat-form><div data-chat-reply hidden></div>'+
    '<label>Message<textarea name="text" rows="3" maxlength="2000" required></textarea></label>'+
    (admin?'':'<label data-chat-audience>Audience<select name="visibility">'+option('shared',task.projectId?'Everyone on this project':'Everyone on this task','shared')+
      option('private','Only me and Vetella admins','shared')+'</select></label>')+
    submit('Post message')+'</form></div></details>';
}

export function enableDiscussions(app,rememberOpen) {
  async function load(panel,before=null) {
    const status=panel.querySelector('[data-chat-status]');
    if(!panel.dataset.loaded)status.textContent='Loading discussion…';
    const request=String(Number(panel.dataset.chatRequest??0)+1);
    panel.dataset.chatRequest=request;
    try {
      const page=await api('discussion',{task:panel.dataset.discussion,before});
      if(panel.dataset.chatRequest!==request)return;
      panel.dataset.loaded='true';
      display(panel,page,Boolean(before));
      status.textContent='';
    } catch(error) {
      if(panel.dataset.chatRequest===request)status.textContent=error.message;
    }
  }
  function display(panel,{messages,older},isOlder=false) {
    panel.dataset.older=String(isOlder);
    const page=panel.querySelector('[data-chat-page]');
    const feed=panel.querySelector('[data-chat-feed]');
    const buttons=isOlder?'<button type="button" class="button outline" data-chat-refresh>Latest messages</button>':refreshButton;
    const olderButton=
      (older?'<button type="button" class="button outline" data-chat-older="'+esc(messages[0].id)+'">Older messages</button>':'');
    const html=messages.length?messages.map(item=>'<li><article><header><strong>'+esc(item.author)+(item.admin?' · Admin':'')+'</strong>'+
      (item.private?'<span class="state-tag" data-tone="attention">Private to contributor and admins</span>':'')+
      '<time datetime="'+esc(item.date)+'">'+esc(new Date(item.date).toLocaleString())+'</time></header>'+
      (item.quote?'<blockquote>'+esc(item.quote)+'</blockquote>':'')+
      '<p class="work-text">'+esc(item.text)+'</p>'+
      '<button type="button" class="button outline" data-chat-parent="'+esc(item.id)+'" data-private="'+item.private+'" data-author="'+esc(item.author)+'">Reply</button></article></li>').join(''):
      '<li class="work-empty">No messages yet. Start the discussion.</li>';
    const community=panel.hasAttribute('data-community');
    const follow=community && !isOlder && (!feed.dataset.markup || panel.dataset.lastPage==='older' || feed.scrollHeight-feed.scrollTop-feed.clientHeight<60);
    panel.dataset.lastPage=isOlder?'older':'latest';
    if(page.dataset.markup!==buttons+olderButton){page.innerHTML=buttons+olderButton;page.dataset.markup=buttons+olderButton;}
    if(feed.dataset.markup!==html){feed.innerHTML=html;feed.dataset.markup=html;if(community)feed.scrollTop=follow?feed.scrollHeight:isOlder?0:feed.scrollTop;}
  }
  function reply(form,button) {
    const banner=form.querySelector('[data-chat-reply]');
    form.dataset.parent=button?.dataset.chatParent??'';
    banner.hidden=!button;
    banner.innerHTML=button?'Replying to '+esc(button.dataset.author)+(button.dataset.private==='true'?' · Private':' · Shared')+
      ' <button type="button" class="button outline" data-chat-cancel>Cancel reply</button>':'';
    const audience=form.querySelector('[data-chat-audience]');
    if(audience){
      audience.hidden=Boolean(button);
      audience.querySelector('select').disabled=Boolean(button);
    }
    if(button)form.elements.text.focus();
  }

  app.addEventListener('toggle',event=>{
    const panel=event.target;
    if(panel.matches('[data-discussion][open]')){
      rememberOpen(panel.dataset.discussion);
      load(panel);
    }
    if(panel.matches('[data-discussion]:not([open])'))rememberOpen(null,panel.dataset.discussion);
  },true);
  app.addEventListener('click',event=>{
    const button=event.target.closest('[data-chat-refresh],[data-chat-older],[data-chat-parent],[data-chat-cancel]');
    if(!button)return;
    const panel=button.closest('[data-discussion]');
    if(button.hasAttribute('data-chat-refresh') || button.dataset.chatOlder)load(panel,button.dataset.chatOlder);
    else reply(panel.querySelector('form'),button.hasAttribute('data-chat-cancel')?null:button);
  });
  app.addEventListener('submit',async event=>{
    const form=event.target;
    if(!form.matches('[data-chat-form]'))return;
    event.preventDefault();
    const panel=form.closest('[data-discussion]');
    const status=panel.querySelector('[data-chat-status]');
    const button=form.querySelector('[type=submit]');
    button.disabled=true;
    try {
      const fields=new FormData(form);
      const result=await api('discussion-post',{task:panel.dataset.discussion,parent:form.dataset.parent||null,
        visibility:fields.get('visibility')??'shared',text:fields.get('text')});
      panel.dataset.chatRequest=String(Number(panel.dataset.chatRequest??0)+1);
      panel.dataset.loaded='true';
      form.reset();
      reply(form,null);
      panel.dataset.lastPage='older';
      display(panel,result);
      status.textContent='Message posted.';
    } catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  });
  setInterval(()=>{
    if(document.hidden)return;
    for(const panel of app.querySelectorAll('[data-discussion][open][data-older="false"],[data-community][data-older="false"]')){
      if(!panel.querySelector('[type=submit]').disabled)load(panel);
    }
  },20000);
  return load;
}
