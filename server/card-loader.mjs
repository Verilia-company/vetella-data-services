import {getCache} from '@vercel/functions';
import {database} from './workspace-db.mjs';
import {card,key} from './project-card.mjs';
import {voiceCard} from './voice-card.mjs';
import {capacity} from '../public/assets/task-plan.js';

export async function loadCard(id,lang){
 if(id==='voice')return voiceCard(lang);
 if(typeof id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(id)||process.env.VERCEL_ENV!=='production')return null;
 if(id==='true-face-2026'){
   const brief=await database('true_face_brief',null,{});
   // Same fixed terms as the public Train Plex agreement.
   return brief?card({...brief,id,reward:4,currency:'USD',full:!!capacity(brief)}):null;
 }
 return card(await getCache().get(key(id)));
}
