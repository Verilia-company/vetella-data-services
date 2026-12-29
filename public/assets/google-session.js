// Only correlate an attempt in this tab. Google credentials stay with the
// auth provider. Neither a stored hint nor an account name grants access.
const pendingKey="vetella:google:pending";
const handoffKey="vetella:google:handoff";
const mismatch=()=>Error("We couldn’t confirm the selected Google account. Please choose it again.");
export const freshSession=client=>client.getSession({
  query:{disableCookieCache:true},
  fetchOptions:{headers:{"X-Force-Fetch":"true"},cache:"no-store"}
});

export function randomId(){
  if(crypto.randomUUID)return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function beginGoogle(next,email=""){
  const attempt=randomId();
  sessionStorage.removeItem(handoffKey);
  sessionStorage.setItem(pendingKey,JSON.stringify({attempt,started:Date.now(),email}));
  return location.origin+"/auth/callback?"+new URLSearchParams({next,attempt});
}
export function googleAttempt(params){
  const pending=JSON.parse(sessionStorage.getItem(pendingKey)||"null");
  if(!pending || params.get("attempt")!==pending.attempt || params.has("error") ||
    Date.now()-pending.started>30*60*1000)throw mismatch();
  return pending;
}
export function checkGoogle(session,pending){
  const {user,session:record}=session.data??{};
  const created=Date.parse(record?.createdAt);
  if(session.error||!user?.id||!user.email||!record?.id||
     !Number.isFinite(created)||created<pending.started-90000||
     (pending.email&&user.email.toLowerCase()!==pending.email.toLowerCase()))throw mismatch();
  return user.id;
}
async function confirmedRead(client){
  for(const delay of [0,350,1000]){
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    let session;
    try{session=await freshSession(client);}
    catch(error){if(delay===1000)throw error;continue;}
    if(session?.data?.user || session?.error?.status===429 || session?.error?.status===403)return session;
  }
  throw mismatch();
}
export async function finishGoogle(client,pending,expectedId){
  // The first request redeems Neon's verifier. Confirm the browser kept
  // the same identity before opening any account-specific page.
  // Direct One Tap has no verifier. Never replay an OAuth exchange.
  const initial=pending.email?await confirmedRead(client):await freshSession(client);
  const id=checkGoogle(initial,pending);
  if(expectedId && id!==expectedId)throw mismatch();
  const current=await confirmedRead(client);
  if(checkGoogle(current,pending)!==id||initial.data.session.id!==current.data.session.id)throw mismatch();
  sessionStorage.setItem(handoffKey,JSON.stringify({id,expires:Date.now()+90000}));
  sessionStorage.removeItem(pendingKey);
  return current;
}
export async function workspaceSession(client){
  let pin;
  try{pin=JSON.parse(sessionStorage.getItem(handoffKey)||"null");}
  catch{throw Error('Allow site storage and reopen Vetella in your browser.');}
  if(!pin || pin.expires<Date.now())return client.getSession();
  const session=await confirmedRead(client);
  if(session.error||session.data?.user?.id!==pin.id)throw mismatch();
  sessionStorage.removeItem(handoffKey);
  return session;
}
export function clearGoogle(){
  sessionStorage.removeItem(pendingKey);
  sessionStorage.removeItem(handoffKey);
}
