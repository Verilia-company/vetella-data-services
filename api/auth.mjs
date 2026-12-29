// Same-origin Neon Auth transport. Only forward the SDK operations we use.
const reads=new Set(['get-session','token','token/anonymous']);
const writes=new Set(['sign-in/social','sign-in/email','sign-up/email','sign-out',
  'email-otp/send-verification-otp','email-otp/verify-email','email-otp/reset-password']);
const production=new Set(['vetelladata.com','vetella-data-services.vercel.app']);
const neonCookie=/^__Secure-neon-auth\.[\w.-]+=/;
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/json');
  const fail=(code,message)=>{res.statusCode=code;res.end(JSON.stringify({message}));};
  const local=process.env.WORKSPACE_ENV==='development';
  const host=req.headers.host;
  const origin=(local?'http://':'https://')+host;
  if(process.env.VERCEL_ENV==='preview'||process.env.SERVE_DIST||
    !(local?/^(localhost|127\.0\.0\.1|\[::1\]):3000$/.test(host):production.has(host))||
    req.headers['x-vetella-auth']!=='1'||(req.headers.origin&&req.headers.origin!==origin)||
    (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))
    return fail(403,'Open Vetella directly to sign in.');
  const url=new URL(req.url,origin);
  const path=url.pathname.startsWith('/api/auth/')?url.pathname.slice(10):req.query?.route;
  const post=req.method==='POST';
  if(!(post?writes.has(path):req.method==='GET'&&reads.has(path)))
    return fail(404,'Unsupported authentication request.');
  const branch=local?'ep-little-rain-bh47xjwo':'ep-damp-morning-bh9j0g3u';
  const upstream=new URL('https://'+branch+'.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth/'+path);
  for(const key of ['neon_auth_session_verifier','disableCookieCache','disableRefresh'])
    if(url.searchParams.has(key))upstream.searchParams.set(key,url.searchParams.get(key));
  const headers={origin,'x-neon-auth-middleware':'true'};
  for(const key of ['user-agent','x-neon-client-info'])
    if(req.headers[key])headers[key]=req.headers[key];
  const cookies=(req.headers.cookie||'').split(/;\s*/).filter(c=>neonCookie.test(c));
  if(cookies.length)headers.cookie=cookies.join('; ');
  let body,oneTap=false;
  if(post){
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return fail(415,'JSON required.');
    headers['content-type']='application/json';
    body=typeof req.body==='string'?req.body:JSON.stringify(req.body??{});
    if(body.length>32768)return fail(413,'Request too large.');
    if(path==='sign-in/social'){
      try{oneTap=!!JSON.parse(body)?.idToken?.token;}
      catch{return fail(400,'Invalid sign-in request.');}
    }
  }
  try{
    const result=await fetch(upstream,{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(15000)});
    let payload=await result.text();
    // The SDK follows redirect responses before returning control to our UI.
    // One Tap must only establish a session or offer an explicit fallback.
    if(oneTap && result.ok){
      const data=JSON.parse(payload);
      if(data?.url || data?.redirect){
        console.warn('auth.one_tap.redirect_suppressed');
        payload=JSON.stringify({redirect:false,user:data.user??null});
      }
    }
    if(!result.ok && !(path==='get-session'&&result.status===401&&!cookies.length))
      console.warn('auth.provider_failure',oneTap?'one-tap':path,result.status);
    const set=result.headers.getSetCookie().filter(c=>neonCookie.test(c)).map(c=>{
      const [pair,...attrs]=c.split(/;\s*/);
      return [pair,...attrs.filter(a=>/^(expires|max-age)=/i.test(a)),
        'Path=/','HttpOnly','Secure','SameSite=Lax'].join('; ');
    });
    if(set.length)res.setHeader('Set-Cookie',set);
    for(const key of ['set-auth-jwt','retry-after','date'])
      if(result.headers.has(key))res.setHeader(key,result.headers.get(key));
    res.statusCode=result.status;
    res.end(payload);
  }catch{
    console.warn('auth.transport_failure',oneTap?'one-tap':path);
    return fail(502,'Sign-in service unavailable. Please try again.');
  }
}
