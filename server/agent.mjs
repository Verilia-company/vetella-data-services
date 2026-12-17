import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {perform} from './actions.mjs';
import {stateFor,withState} from './state.mjs';

export const origin='https://vetelladata.com', resource=origin+'/api/mcp',scope='tasks:post';
export const digest=s=>createHash('sha256').update(s).digest('base64url');
const secret=()=>randomBytes(32).toString('base64url');
const sign=(type,s)=>createHmac('sha256',process.env.WORKSPACE_SERVICE_KEY).update('vetella-agent-v1/'+type+'/'+s).digest('base64url');
const valid=(a,b)=>typeof a==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const callback=s=>typeof s==='string'&&/^https:\/\/chatgpt\.com\/(?:connector_platform_oauth_redirect|connector\/oauth\/[a-zA-Z0-9_-]{1,180})$/.test(s);
export function registration(input){
 const urls=input.redirect_uris;
 if(!Array.isArray(urls)||urls.length!==1||!callback(urls[0]))throw Error('invalid_redirect_uri');
 return {client_id:'vetella_'+sign('client',urls[0]),client_name:'ChatGPT',redirect_uris:urls,
   grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'};
}
function authorize(p){
 if(!callback(p.redirect_uri)||p.client_id!==registration({redirect_uris:[p.redirect_uri]}).client_id||
 p.response_type!=='code'||p.code_challenge_method!=='S256'||!/^[-\w]{43}$/.test(p.code_challenge||'')||
 typeof p.state!=='string'||!p.state||p.state.length>4000||p.resource&&p.resource!==resource||p.scope&&p.scope!==scope)
   throw Error('Invalid ChatGPT authorization. Restart the connection.');
 return {client:p.client_id,redirect:p.redirect_uri,challenge:p.code_challenge};
}
export async function manage(input,db){
 if(input.op==='dashboard'||input.op==='revoke')return db(input.op,{});
 if(input.op==='connect'){
   const p=input.params,bind=authorize(p),code=secret();
   await db('connect',{...bind,code:digest(code)});
   const u=new URL(bind.redirect);
   u.search=new URLSearchParams({code,state:p.state,iss:origin}).toString();
   return {url:u.href};
 }
 if(input.op==='manual'){
   const {task,hash}=prepare(input.brief);
   return db('manual',{task,hash});
 }
 throw Error('Unsupported operation.');
}
export async function exchange(p,db){
 if(!p.client_id||p.resource&&p.resource!==resource||p.scope&&p.scope!==scope)throw Error('invalid_grant');
 const access_token=secret(),refresh_token=secret();
 const args={client:p.client_id,newAccess:digest(access_token),newRefresh:digest(refresh_token)};
 if(p.grant_type==='authorization_code'&&p.code&&/^[\w.~\-]{43,128}$/.test(p.code_verifier||'')&&callback(p.redirect_uri))
   await db('exchange',{...args,code:digest(p.code),redirect:p.redirect_uri,challenge:digest(p.code_verifier)});
 else if(p.grant_type==='refresh_token'&&p.refresh_token)await db('refresh',{...args,refresh:digest(p.refresh_token)});
 else throw Error('invalid_grant');
 return {access_token,refresh_token,token_type:'Bearer',expires_in:3600,scope};
}
const str=maxLength=>({type:'string',minLength:1,maxLength});
const fields={mode:{type:'string',enum:['draft','upcoming','live']},title:str(100),description:str(300),instructions:str(4000),
 skill:str(80),currency:{type:'string',enum:['USD','UGX']},reward:{type:'number',minimum:0,maximum:99999999},
 peopleCap:{type:'integer',minimum:1,maximum:999999},submissionLimit:{type:'integer',minimum:1,maximum:100},
 submissionsOpen:{type:'string',format:'date'},submissionsClose:{type:'string',format:'date'},
 criteria:str(2000),questions:{type:'array',maxItems:12,items:str(300)},
 earlyBonus:{type:'boolean',description:'Upcoming only. Default true: early contributors earn 10% extra on approved work. Set false to pay the base rate only.'},
 payPending:{type:'boolean',description:'Upcoming only. True opens reservations before pay is agreed; reward is then an optional estimate (0 if unknown). Confirm the rate in the workspace before production.'}};
export const briefSchema={type:'object',properties:fields,required:['mode','title','description','instructions','skill','currency','reward','peopleCap','submissionLimit'],additionalProperties:false};
export function prepare(b){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!Object.hasOwn(fields,k))||
   briefSchema.required.some(k=>!Object.hasOwn(b,k)))throw Error('Use the provided task template and all required fields.');
 const brief={};
 for(const [k,s] of Object.entries(fields)){
   if(!Object.hasOwn(b,k))continue;
   const v=b[k];
   if(s.enum&&!s.enum.includes(v)||s.type==='string'&&(typeof v!=='string'||!v.trim()||v.length>s.maxLength)||
     s.type==='integer'&&(!Number.isSafeInteger(v)||v<s.minimum||v>s.maximum)||
     s.type==='number'&&(!Number.isFinite(v)||v<0||(b.mode!=='draft'&&v===0&&!(b.mode==='upcoming'&&b.payPending===true)))||
     s.type==='boolean'&&(typeof v!=='boolean'||b.mode==='live')||
     s.type==='array'&&(!Array.isArray(v)||v.some(q=>typeof q!=='string')))throw Error('Check '+k+'.');
   brief[k]=typeof v==='string'?v.trim():v;
 }
 if(brief.submissionsClose && brief.submissionsClose<new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala'}).format(new Date()))throw Error('Deadline has passed.');
 const state=stateFor({identity:{admin:true,email:'agent@vetella.invalid'},rows:[],editions:{}});
 const id=withState(state,()=>perform(state,'task',{...brief,requiresApproval:'yes',publish:b.mode!=='draft',upcoming:b.mode==='upcoming'}));
 const task=state.data['vetella-test-tasks'].find(t=>t.id===id);
 return {brief,task,hash:digest(JSON.stringify(brief))};
}
const annotations=readOnlyHint=>({readOnlyHint,destructiveHint:false,openWorldHint:!readOnlyHint,idempotentHint:true});
const auth=[{type:'oauth2',scopes:[scope]}];
export const tools=[
 {name:'preview_task',description:'Validate a Vetella brief. Show the entire result to the admin and ask for approval before posting. Never guess pay, limits or confirmation. Upcoming means free reservations, with 10% extra on approved work unless earlyBonus is false. For Upcoming, set payPending true when the pay is not agreed yet; never invent a figure. Live opens applications. All require screening.',inputSchema:briefSchema,annotations:annotations(true),securitySchemes:auth},
 {name:'post_task',description:'Save a draft or post a reviewed task to Vetella. Only call after the user explicitly approves the exact preview. Resending the same brief returns the existing task.',inputSchema:{type:'object',properties:{brief:briefSchema,approval:str(120)},required:['brief','approval'],additionalProperties:false},annotations:annotations(false),securitySchemes:auth},
 {name:'get_task_status',description:'Check the status of one task created by this administrator through the assistant.',inputSchema:{type:'object',properties:{id:{type:'string',format:'uuid'}},required:['id'],additionalProperties:false},annotations:annotations(true),securitySchemes:auth}
];
export async function invoke(name,input,access,db){
 if(name==='get_task_status'){
   if(!/^[a-f0-9-]{36}$/.test(input.id))throw Error('Check the task ID.');
   return db('status',{access,id:input.id});
 }
 const preview=name==='preview_task';
 if(!preview&&name!=='post_task')throw Error('Unknown tool.');
 const {brief,hash,task}=prepare(preview?input:input.brief);
 const proof=expires=>expires+'.'+sign('review',access+'/'+hash+'/'+expires);
 if(preview){
   await db('verify',{access});
   return {brief,approval:proof(Date.now()+900000),screening:'Admin approval required',bonus:task.stage&&task.earlyBonus!==false?'10% on approved early contributor work':'None',pay:task.payPending?(task.reward>0?'Estimate, to be confirmed':'To be confirmed'):'Confirmed',visibility:task.stage?'Unconfirmed reservations only':task.status};
 }
 const until=Number(String(input.approval).split('.')[0]);
 if(!Number.isSafeInteger(until)||until<Date.now()||!valid(input.approval,proof(until)))throw Error('Preview the exact brief again before posting.');
 return db('post',{task,access,hash});
}
