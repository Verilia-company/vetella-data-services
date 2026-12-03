const localFile=/^\/assets\/media\/[\w.-]+$/;
function address(value){
  if(typeof value!=='string')return null;
  if(localFile.test(value))return new URL(value,'https://vetella.invalid');
  try {
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password?url:null;
  }catch{return null;}
}
export function parseVideo(value) {
  const url=address(value);
  if(!url)return null;
  if(/\.(?:mp4|webm|ogv)$/i.test(url.pathname))return {file:localFile.test(value)?value:url.href};
  if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(url.hostname)){
    const match=url.pathname.match(/^\/(?:video\/)?(\d{1,12})(?:\/([a-zA-Z0-9]{6,64}))?\/?$/);
    if(!match)return null;
    const hash=match[2]||url.searchParams.get('h');
    if(hash && !/^[\w-]{6,64}$/.test(hash))return null;
    return hash?{vimeo:match[1],hash}:{vimeo:match[1]};
  }
  if(!['youtu.be','youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(url.hostname))return null;
  const playlist=url.searchParams.get('list');
  if(playlist && /^[-\w]{10,100}$/.test(playlist) && url.pathname==='/playlist') return {playlist};
  const id=url.hostname==='youtu.be'?url.pathname.slice(1):url.searchParams.get('v')??url.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)$/)?.[1];
  return id && /^[\w-]{11}$/.test(id)?{id}:null;
}
export function mediaLink(item){
  if(item.file)return item.file;
  if(item.vimeo)return 'https://vimeo.com/'+item.vimeo+(item.hash?'/'+item.hash:'');
  if(item.playlist)return 'https://www.youtube.com/playlist?list='+item.playlist;
  return item.id?'https://www.youtube.com/watch?v='+item.id:'';
}
export const validCaptions=value=>Boolean(address(value)?.pathname.match(/\.vtt$/i));
