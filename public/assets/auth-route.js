const fallback='/workspace';
export function destination(value,origin){
  try{
    const u=new URL(value||fallback,origin);
    if(u.pathname==='/course-studio'||u.pathname==='/course-studio.html'||u.pathname==='/workspace/courses'){
      u.pathname=u.searchParams.has('course')||u.searchParams.has('new')?'/workspace/courses/editor':'/workspace/courses';
    }
    if(u.origin!==origin||u.username||u.password||!/^\/(?:(?:workspace|(?:admin|client|contributor)-portal)(?:\/[a-z-]+)?|mobile|workspace\/courses\/editor|academy(?:\/[a-z0-9-]+)?)$/.test(u.pathname))return fallback;
    return u.pathname+u.search+u.hash;
  }catch{return fallback;}
}
export function authPath(next,origin=location.origin){
  return '/auth?'+new URLSearchParams({next:destination(next,origin)});
}
export const currentPage=()=>location.pathname.replace(/\.html$/,'')+location.search+location.hash;
