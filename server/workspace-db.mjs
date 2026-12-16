const development=process.env.WORKSPACE_ENV==='development';
const branch=development?'ep-little-rain-bh47xjwo':'ep-damp-morning-bh9j0g3u';
export const endpoint='https://'+branch+'.apirest.c-10.eu-central-1.aws.neon.tech/neondb/rest/v1/rpc/';
// token is the member's bearer token, or null for server jobs, which run as the Data API's anonymous role.
export async function database(name,token,params){
 const response=await fetch(endpoint+name,{method:'POST',headers:{...(token?{Authorization:token}:{}),'Content-Type':'application/json'},body:JSON.stringify({...params,service_key:process.env.WORKSPACE_SERVICE_KEY}),signal:AbortSignal.timeout(15000)});
 const body=await response.json();
 if(!response.ok){const conflict=body.code==='40001',rate=body.message?.startsWith('Too many enquiries');
 const discussionAccess=['workspace_chats','workspace_discussion','workspace_media'].includes(name) && body.message==='Discussion access required';
 // These functions raise P0001 with a message written for the person using the workspace.
 const discussionInput=['workspace_media','workspace_delete_account'].includes(name) && body.code==='P0001';
 const adminOnly=name==='workspace_delete_account' && body.code==='42501';
 const error=Error(adminOnly?'Administrator access required.':discussionAccess?'You do not have access to this discussion.':discussionInput?body.message:conflict?'Workspace changed. Please retry.':rate?body.message:response.status===401?'Your session expired. Sign in again.':'Workspace service unavailable.');
 if(typeof body.code==='string' && /^[A-Z0-9]{5,9}$/.test(body.code))error.dbCode=body.code;
 error.status=adminOnly||discussionAccess?403:discussionInput?400:conflict?409:rate?429:response.status===401?401:503;throw error;}
 return body;
}
