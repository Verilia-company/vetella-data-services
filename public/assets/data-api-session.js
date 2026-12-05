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
  // Exchange a stale SDK session once, and only replay the read-only snapshot.
  try {
    const view=await request(session);
    if(view.user || !session.data?.user || session.data.user.emailVerified===false)return view;
  } catch(error) {
    if(error.status!==401 || !session.data?.user)throw error;
  }

  const fresh=await client.getSession(freshRequest);
  if(fresh.error || !fresh.data?.user || fresh.data.user.id!==session.data.user.id)
    throw Error('Could not reconnect your sign-in session. Try again or sign in again.');
  const view=await request(fresh);
  if(!view.user && fresh.data.user.emailVerified!==false)
    throw Error('We couldn’t open your workspace after sign-in. Try again or sign in again.');
  return view;
}
