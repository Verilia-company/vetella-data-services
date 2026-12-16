import {getSession,readLocal} from './contributor-state.js';

// Counts a learner's assigned test price as seen the first time it is on screen.
// The server keeps one record per learner and course; this module avoids resending ids it already knows about.
const sent=new Set();
export function priceSeen(ids,placement){
  const user=getSession();
  if(user?.role!=='contributor'||user.paused)return;
  const offers=readLocal('courseOffers',{}),known=new Set(readLocal('seenPrices',[]));
  const fresh=[...new Set(ids)].filter(id=>offers[id]?.experiment&&!known.has(id)&&!sent.has(id)).slice(0,50);
  if(!fresh.length)return;
  fresh.forEach(id=>sent.add(id));
  import('./workspace-cloud.js').then(({api})=>api('price-seen',{ids:fresh,placement}))
    .catch(()=>fresh.forEach(id=>sent.delete(id)));
}

// Watches elements marked data-price-course and counts each price once at least half of it is on screen.
const watched=new Map(),queue=new Map();
let observer,timer;
function flush(){
  timer=null;
  for(const [placement,ids] of queue)priceSeen([...ids],placement);
  queue.clear();
}
export function observePrices(root,placement){
  if(!root||typeof IntersectionObserver==='undefined')return;
  observer??=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      const [id,where]=watched.get(entry.target)??[];
      observer.unobserve(entry.target);
      watched.delete(entry.target);
      if(!id)continue;
      if(!queue.has(where))queue.set(where,new Set());
      queue.get(where).add(id);
    }
    if(queue.size&&!timer)timer=setTimeout(flush,300);
  },{threshold:0.5});
  for(const element of watched.keys())if(!element.isConnected){observer.unobserve(element);watched.delete(element);}
  const targets=[...root.querySelectorAll('[data-price-course]')];
  if(root.matches?.('[data-price-course]'))targets.push(root);
  for(const element of targets){
    if(watched.has(element))continue;
    watched.set(element,[element.dataset.priceCourse,placement]);
    observer.observe(element);
  }
}
