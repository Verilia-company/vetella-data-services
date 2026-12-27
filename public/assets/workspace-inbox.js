import {memberButton} from './member-panel.js';
import {pushMarkup,openBrowserPush,showAppBadge} from './workspace-push.js';
import {writeLocal} from './contributor-state.js';
import {api} from './workspace-cloud.js';
import {dateLabel,esc,tabPath} from './workspace-ui.js';

export function bell(unread,active) {
  return '<a class="inbox-bell" href="'+tabPath('notifications')+'" aria-label="'+bellLabel(unread)+'"'+(active?' aria-current="page"':'')+'>'+
    '<span class="inbox-bell-icon" aria-hidden="true"></span>'+
    '<span class="inbox-badge" data-inbox-badge aria-hidden="true"'+(unread?'':' hidden')+'>'+badge(unread)+'</span></a>';
}

const bellLabel=count=>count?'Notifications, '+count+' unread':'Notifications';
const badge=count=>count>99?'99+':String(count);

export const inboxMarkup=()=>pushMarkup()+'<section class="workspace-inbox" aria-label="Notification inbox" data-inbox>'+
  '<div class="inbox-tools"><button type="button" data-direct-inbox>Private messages</button><div class="inbox-filters" role="group" aria-label="Filter notifications">'+
  '<button type="button" data-inbox-filter="all" aria-pressed="true">All</button>'+
  '<button type="button" data-inbox-filter="action" aria-pressed="false">Needs action</button></div>'+
  '<button type="button" data-inbox-refresh>Refresh</button>'+
  '<button class="inbox-mark" type="button" data-inbox-mark disabled>Mark all as read</button></div>'+
  '<p class="inbox-status" role="status">Loading notifications…</p><div data-inbox-items></div></section>';

function updateBell(app,count) {
  writeLocal('notificationUnread',count);
  showAppBadge(count);
  const counter=app.querySelector('[data-inbox-badge]');
  if(!counter)return;
  counter.textContent=badge(count);
  counter.hidden=!count;
  counter.parentElement.setAttribute('aria-label',bellLabel(count));
}

function destination(item) {
  const url=new URL(item.link,location.origin);
  const [,root,tab]=url.pathname.split('/');
  if(url.origin!==location.origin || root!=='workspace' || !/^[a-z-]+$/.test(tab??''))return '';
  return tabPath(tab)+url.search;
}

function itemMarkup(item) {
  const href=destination(item);
  const content='<span class="inbox-title">'+(!item.read?'<span class="inbox-dot" aria-label="Unread"></span>':'')+esc(item.title)+'</span>'+
    '<span class="inbox-detail">'+esc(item.detail)+'</span><span class="inbox-meta">'+esc(dateLabel(item.date))+
    (item.actionable?' <span class="inbox-action-label">Needs action</span>':'')+'</span>';
  const person=item.member?memberButton(item.member):'';
  const notification=href?'<a class="inbox-item" data-inbox-open="'+esc(item.id)+'" href="'+esc(href)+'">'+content+'</a>':
    '<div class="inbox-item">'+content+'</div>';
  return person?'<article><div style="padding:0 16px">'+person+'</div>'+notification+'</article>':notification;
}

export function openInbox(app) {
  const panel=app.querySelector('[data-inbox]');
  if(!panel)return;
  void openBrowserPush(app.querySelector('[data-browser-push]'),api);
  const status=panel.querySelector('.inbox-status');
  const list=panel.querySelector('[data-inbox-items]');
  const mark=panel.querySelector('[data-inbox-mark]');
  let items=[],filter='all',busy=false,loaded=false,loading=false;
  function draw() {
    if(!loaded)return;
    const visible=filter==='action'?items.filter(item=>item.actionable):items;
    list.innerHTML=visible.length?visible.map(itemMarkup).join(''):
      '<p class="inbox-empty">'+(filter==='action'?'You’re all caught up.':'You have no notifications yet.')+'</p>';
    mark.disabled=busy || !items.some(item=>!item.read);
  }
  async function load() {
    if(busy || loading)return;
    loading=true;
    try {
      const result=await api('notifications');
      if(!panel.isConnected)return;
      items=result.items;
      loaded=true;
      status.textContent='';
      updateBell(app,result.unread);
      draw();
    } catch {
      if(panel.isConnected)status.textContent='Couldn’t load notifications. Use Refresh to try again.';
    } finally {loading=false;}
  }
  panel.addEventListener('click',async event=>{
    if(event.target.closest('[data-inbox-refresh]')){void load();return;}
    const button=event.target.closest('[data-inbox-filter]');
    if(button){
      filter=button.dataset.inboxFilter;
      for(const choice of panel.querySelectorAll('[data-inbox-filter]'))
        choice.setAttribute('aria-pressed',String(choice===button));
      draw();
      return;
    }
    const item=event.target.closest('[data-inbox-open]');
    if(item && (event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey))return;
    if(!item && !event.target.closest('[data-inbox-mark]'))return;
    event.preventDefault();
    event.stopPropagation();
    if(busy)return;
    busy=true;
    mark.disabled=true;
    try {
      const result=!item || items.some(notice=>notice.id===item.dataset.inboxOpen && !notice.read)?
        await api('notification-read',{id:item?.dataset.inboxOpen??'all'}):null;
      if(!panel.isConnected)return;
      if(item)location.assign(item.href);
      else {
        items=result.items;
        updateBell(app,result.unread);
        status.textContent='Notifications marked as read.';
      }
    } catch {
      if(panel.isConnected){
        status.textContent='Couldn’t mark this as read. Please try again.';
        if(item)location.assign(item.href);
      }
    } finally {
      busy=false;
      if(!item)draw();
    }
  });
  void load();
}

