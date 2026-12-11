const fallback='/workspace';
export function destination(value,origin){
  try{
    const u=new URL(value||fallback,origin);
    if(u.origin!==origin||u.username||u.password||!/^\/(?:(?:workspace|(?:admin|client|contributor)-portal)(?:\/[a-z-]+)?|mobile|course-studio|academy(?:\/[a-z0-9-]+)?)$/.test(u.pathname))return fallback;
    return u.pathname+u.search+u.hash;
  }catch{return fallback;}
}
export function authPath(next,origin=location.origin){
  return '/auth?'+new URLSearchParams({next:destination(next,origin)});
}
export const currentPage=()=>location.pathname.replace(/\.html$/,'')+location.search+location.hash;
