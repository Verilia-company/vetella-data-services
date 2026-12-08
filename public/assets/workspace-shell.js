import {esc,tabPath} from './workspace-ui.js';
import {bell} from './workspace-inbox.js';
import {initials,roleLabels} from './workspace-profile.js';
import {themeButtonMarkup,themeLogoPath} from './theme.js';

const primaryTabs={
  admin:[['overview','Home','home'],['tasks','Tasks','tasks'],['reviews','Reviews','reviews']],
  client:[['overview','Home','home'],['projects','Projects','folder'],['profile','Profile','profile']],
  contributor:[['overview','Home','home'],['tasks','Tasks','tasks'],['learning','Learning','learning']]
};
const icon=name=>'<span class="workspace-icon icon-'+name+'" aria-hidden="true"></span>';
const brand='<a class="workspace-brand" href="/workspace" aria-label="Vetella workspace"><img src="'+themeLogoPath()+'" width="116" height="46" alt=""></a>';
const current=(tab,active)=>tab===active?' aria-current="page"':'';

function navigation(tabs,active,label) {
  return '<nav class="workspace-nav" aria-label="'+label+'">'+Object.entries(tabs).map(([key,name])=>
    '<a href="'+tabPath(key)+'"'+current(key,active)+'>'+esc(name)+'</a>').join('')+'</nav>';
}

function workspaceLinks(role) {
  return '<a href="/academy">Browse Academy</a>'+
    (role==='admin'?'<a href="/course-studio">Course Studio</a>':'')+'<a href="/">Vetella website</a>';
}

export function workspaceShell({user,tabs,tab,title,message,content,unread}) {
  const mainTabs=primaryTabs[user.role];
  const main=mainTabs.map(([key,label,symbol])=>'<a href="'+tabPath(key)+'"'+current(key,tab)+'>'+
    icon(symbol)+'<span>'+label+'</span></a>').join('');
  const moreCurrent=!mainTabs.some(([key])=>key===tab);
  return '<div class="workspace-shell"><aside class="workspace-side">'+brand+
    navigation(tabs,tab,'Workspace sections')+'<div class="side-foot">'+workspaceLinks(user.role)+'</div></aside>'+
    '<header class="workspace-topbar"><div class="workspace-topbar-brand">'+brand+'</div>'+
    '<div class="workspace-header-actions">'+themeButtonMarkup('workspace-theme-toggle')+bell(unread,tab==='notifications')+
    '<a class="profile-avatar workspace-avatar" href="'+tabPath('profile')+'" aria-label="My profile"'+current('profile',tab)+'>'+esc(initials(user.name))+'</a></div></header>'+
    '<div class="workspace-main"><div class="workspace-head"><p class="eyebrow">'+esc(roleLabels[user.role])+'</p>'+
    '<h1 tabindex="-1">'+esc(title)+'</h1></div><p role="status" class="workspace-status" tabindex="-1">'+esc(message)+'</p>'+
    content+'</div>'+
    '<nav class="workspace-dock" aria-label="App tabs">'+main+
    '<button type="button" data-action="open-menu" aria-haspopup="dialog" aria-controls="workspace-more"'+(moreCurrent?' data-current':'')+'>'+
    icon('more')+'<span>More</span></button></nav>'+
    '<dialog id="workspace-more" class="workspace-sheet" aria-labelledby="workspace-more-title"><div class="workspace-sheet-head">'+
    '<h2 id="workspace-more-title">Workspace menu</h2><button class="button outline" type="button" data-action="close-menu" autofocus>Close</button></div>'+
    navigation(tabs,tab,'All workspace sections')+'<div class="workspace-sheet-links">'+workspaceLinks(user.role)+'</div></dialog></div>';
}
