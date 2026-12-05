import {readLocal} from './contributor-state.js';
import {profile,skillTypes,tasks} from './workspace-data.js';
import {action,esc,field,select,submit} from './workspace-ui.js';

export const roleLabels={admin:'Vetella operations',client:'Client workspace',contributor:'Contributor workspace'};

export function initials(name) {
  return String(name??'').trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]??'').join('').toUpperCase()||'V';
}

export function profileView(user) {
  const record=user.role==='admin'?readLocal('staffProfiles',[]).find(item=>item.email===user.email):profile(user.email);
  const {name,skill,languages,availability,organisation,jobTitle}=record??user;
  const specialties=[...new Set([...skillTypes,...tasks().map(task=>task.skill).filter(Boolean),...(skill?[skill]:[])])];
  return '<section class="profile-screen" aria-label="Edit your profile">'+
    '<div class="profile-card"><div class="profile-avatar" aria-hidden="true">'+esc(initials(name))+'</div>'+
    '<div><h2>'+esc(name||'My profile')+'</h2><p>'+esc(user.email)+'</p><span class="state-tag">'+esc(roleLabels[user.role])+'</span></div></div>'+
    '<section class="work-row profile-fields"><h2>Personal details</h2><form data-form="profile">'+
    field('name','Full name',name,'required maxlength="80" autocomplete="name"')+
    (user.role==='contributor'?
      select('skill','Primary specialty',[['','Choose a specialty'],...specialties.map(value=>[value,value])],skill??'')+
      field('languages','Working languages',languages,'maxlength="160" placeholder="English, Luganda"')+
      select('availability','Availability',[['','Choose availability'],['Open to work','Open to work'],['Limited','Limited availability'],['Unavailable','Unavailable']],availability??''):
      (user.role==='client'?field('organisation','Organisation',organisation,'maxlength="100" autocomplete="organization"'):'')+
      field('jobTitle','Job title',jobTitle,'maxlength="100" autocomplete="organization-title"'))+
    submit('Save profile')+'</form></section>'+
    '<section class="work-row profile-fields"><h2>Account</h2><dl class="profile-identity"><dt>Sign-in email</dt><dd>'+esc(user.email)+'</dd></dl>'+
    '<div class="work-row-actions">'+action('app-icon','App icon')+action('logout','Sign out')+'</div></section></section>';
}
