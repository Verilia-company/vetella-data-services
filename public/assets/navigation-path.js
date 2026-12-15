const workspacePages = new Set([
  'tasks', 'opportunities', 'learning', 'certificates', 'submissions', 'assessments',
  'earnings', 'purchases', 'notifications', 'referrals', 'profile', 'community',
  'help', 'support', 'more'
]);
const publicPage = /^\/(?:about|academy|africas-data|contact|contributors|help|install|partner|privacy|quality|services|support|work|working-with-us)?$/;
const publicSection = /^\/(?:academy|services|work|resources|partnerships)\/[a-z0-9-]{1,64}$/;

export function navigationPath(path) {
  if(typeof path!=='string')return null;
  const clean=path.replace(/\/$/,'').replace(/\.html$/,'')||'/';
  if(clean==='/index')return '/';
  if(clean==='/workspace'||publicPage.test(clean)||publicSection.test(clean))return clean;
  const parts=clean.split('/');
  return parts.length===3 && parts[1]==='workspace' && workspacePages.has(parts[2]) ? clean : null;
}
