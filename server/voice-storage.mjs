import {createHash,createHmac} from 'node:crypto';
// Neon object storage for voice recordings. It speaks the S3 API, so requests are signed with AWS Signature V4.
// Browsers upload and play recordings through short-lived signed links; the secret never leaves the server.
export function storageConfig(env=process.env){
 return {endpoint:env.VOICE_STORAGE_ENDPOINT,keyId:env.VOICE_STORAGE_KEY_ID,secret:env.VOICE_STORAGE_SECRET,
   region:env.VOICE_STORAGE_REGION||'eu-central-1',bucket:env.VOICE_STORAGE_BUCKET||'voice-profiles'};
}
export const storageReady=(c=storageConfig())=>Boolean(c.endpoint&&c.keyId&&c.secret&&/^https:\/\//.test(c.endpoint));
const encode=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const hash=s=>createHash('sha256').update(s).digest('hex');
const hmac=(key,s)=>createHmac('sha256',key).update(s).digest();
// A presigned URL for one request. Signed headers must be sent exactly as given.
export function presign(method,key,{expires=900,contentType,now=new Date(),config=storageConfig()}={}){
 if(!storageReady(config))throw Object.assign(Error('Voice recording is not available yet.'),{status:503});
 if(!/^voices\/[0-9a-f-]{36}\.flac$/.test(key))throw Error('Invalid recording key');
 return signedUrl({method,origin:new URL(config.endpoint).origin,path:'/'+[config.bucket,...key.split('/')].map(encode).join('/'),
   region:config.region,keyId:config.keyId,secret:config.secret,expires,now,headers:contentType?{'content-type':contentType}:{}});
}
// AWS Signature Version 4, query-string form (as in the S3 "presigned URL" examples).
export function signedUrl({method,origin,path,region,keyId,secret,expires,now,headers={}}){
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),day=stamp.slice(0,8);
 const scope=day+'/'+region+'/s3/aws4_request',all={host:new URL(origin).host,...headers},names=Object.keys(all).sort(),signed=names.join(';');
 const query={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':keyId+'/'+scope,'X-Amz-Date':stamp,
   'X-Amz-Expires':String(expires),'X-Amz-SignedHeaders':signed};
 const canonicalQuery=Object.keys(query).sort().map(k=>encode(k)+'='+encode(query[k])).join('&');
 const canonical=[method,path,canonicalQuery,names.map(k=>k+':'+all[k]+'\n').join(''),signed,'UNSIGNED-PAYLOAD'].join('\n');
 const toSign=['AWS4-HMAC-SHA256',stamp,scope,hash(canonical)].join('\n');
 const signingKey=hmac(hmac(hmac(hmac('AWS4'+secret,day),region),'s3'),'aws4_request');
 return origin+path+'?'+canonicalQuery+'&X-Amz-Signature='+createHmac('sha256',signingKey).update(toSign).digest('hex');
}
// Reads the FLAC header the browser uploaded: its size and what the stream says about itself.
export async function inspectRecording(key,{config=storageConfig(),fetcher=fetch}={}){
 const response=await fetcher(presign('GET',key,{expires:120,config}),{headers:{Range:'bytes=0-41'},signal:AbortSignal.timeout(15000)});
 if(response.status===404)return null;
 if(![200,206].includes(response.status))throw Object.assign(Error('Recording storage is unavailable. Try again.'),{status:503});
 const range=response.headers.get('content-range'),length=Number(range?.split('/')[1]??response.headers.get('content-length'));
 const head=new Uint8Array(await response.arrayBuffer()).subarray(0,42);
 return {bytes:length,...readStreamInfo(head)};
}
export function readStreamInfo(b){
 if(b.length<42||String.fromCharCode(b[0],b[1],b[2],b[3])!=='fLaC'||(b[4]&0x7f)!==0)return {flac:false};
 const s=b.subarray(8);
 const rate=(s[10]<<12)|(s[11]<<4)|(s[12]>>4),channels=((s[12]>>1)&7)+1,bits=(((s[12]&1)<<4)|(s[13]>>4))+1;
 const total=(s[13]&15)*2**32+((s[14]<<24)>>>0)+(s[15]<<16)+(s[16]<<8)+s[17];
 return {flac:true,rate,channels,bits,samples:total,seconds:rate?Math.round(total/rate*10)/10:0};
}
export async function removeRecording(key,{config=storageConfig(),fetcher=fetch}={}){
 const response=await fetcher(presign('DELETE',key,{expires:120,config}),{method:'DELETE',signal:AbortSignal.timeout(15000)});
 return response.ok||response.status===404;
}
