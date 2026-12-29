import {ensureResponseJson} from './response-json-compat.js';
import {dataApiToken} from './data-api-session.js';
import {createAuthClient} from './neon-sdk-0.7.0-beta.js';
import {developmentBranch} from './neon-environment.js';
const development=developmentBranch || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const endpoint = development ? 'ep-little-rain-bh47xjwo' : 'ep-damp-morning-bh9j0g3u';
const service = type => 'https://'+endpoint+'.'+type+'.c-10.eu-central-1.aws.neon.tech/neondb';
ensureResponseJson();
export const auth = createAuthClient(location.origin+'/api/auth',{fetchOptions:{headers:{'X-Vetella-Auth':'1'}}});
export async function rpc(name, args={}, anonymous=false) {
  const credentials = anonymous ? await auth.getAnonymousToken() : await auth.getSession();
  const token=anonymous?credentials.data?.token:await dataApiToken(auth,credentials);
  if (!token) throw Error(credentials.error?.message || 'Sign in with Google to continue.');
  const response = await fetch(service('apirest')+'/rest/v1/rpc/'+name,{
    method:'POST',cache:'no-store',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(args)
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.message || 'The course service is unavailable. Please retry.');
  return data;
}
