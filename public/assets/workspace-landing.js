// Only route the workspace landing page. Shared task links, referrals and
// course URLs continue to use the existing role-checked detail handlers.
export function workspaceLanding(role,search='',hash=''){
  if(role==='admin'||role==='client')return '/'+role+'-portal'+search+hash;
  if(role!=='contributor')return null;
  if(new URLSearchParams(search).has('course'))return '/contributor-portal'+search;
  const legacy=hash.slice(1);
  if(/^[a-z-]+$/.test(legacy))return '/contributor-portal/'+legacy+search;
  return null;
}
