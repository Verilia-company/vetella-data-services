const freshRequest = {
  fetchOptions: {headers: {'X-Force-Fetch': 'true'}, cache: 'no-store'}
};

function matchesUser(token,user) {
  if(typeof token!=='string' || !user?.id)return false;
  const parts=token.split('.');
  if(parts.length!==3 || parts.some(part=>!part))return false;
  try {
    const claims=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
    return claims.sub===user.id && Number.isFinite(claims.exp) && claims.exp>Date.now()/1000;
  } catch {
    return false;
  }
}

export async function dataApiToken(client,session) {
  if(session.error)throw Error(session.error.message || 'Sign-in service unavailable.');
  const user=session.data?.user;
  const cached=session.data?.session?.token;
  if(matchesUser(cached,user))return cached;
  const fresh=await client.token(freshRequest);
  if(matchesUser(fresh.data?.token,user))return fresh.data.token;
  throw Object.assign(Error('Could not connect your sign-in session. Please retry.'),{status:401});
}

export async function signedInSnapshot(client,session,request) {
  const checked=async current=>{
    const view=await request(current);
    if(view.user && current.data?.user?.email &&
       view.user.email?.toLowerCase()!==current.data.user.email.toLowerCase())
      throw Error('The account changed. Sign in again to continue.');
    return view;
  };
  // Only retry reads. Never reuse the original JWT after a missing identity.
  const owner=session.data?.user;
  const delays=[0,350,900,1800,3000];
  let current=session;
  for(const delay of delays){
    if(delay){
      await new Promise(resolve=>setTimeout(resolve,delay));
      const fresh=await client.getSession({...freshRequest,query:{disableCookieCache:true}});
      const user=fresh.data?.user;
      if(fresh.error || !user?.id || user.id!==owner.id ||
         (owner.email && user.email?.toLowerCase()!==owner.email.toLowerCase()))
        throw Error('Could not reconnect your sign-in session. Try again or sign in again.');
      current=fresh;
      // A fresh session can still carry the same cached data token.
      // Force the token endpoint on later attempts. dataApiToken checks its subject.
      if(delay>=900 && typeof client.token==='function'){
        current={...fresh,data:{...fresh.data,session:{...fresh.data.session,token:null}}};
      }
    }
    try{
      const view=await checked(current);
      if(view.user || !owner?.id || current.data.user.emailVerified===false)return view;
    }catch(error){
      if(!owner?.id || owner.emailVerified===false || ![401,502,503,504].includes(error.status))throw error;
    }
  }
  throw Error('We couldn’t open your workspace after sign-in. Try again to reload your account.');
}
