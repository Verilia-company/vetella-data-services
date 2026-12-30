// Microphone capture for voice profiles. Records the raw signal: the browser's echo cancellation,
// noise suppression and automatic gain are switched off, because they colour the voice and hide the real room.
const tap=`class VetellaTap extends AudioWorkletProcessor{
 constructor(){super();this.buf=new Float32Array(4096);this.n=0;}
 process(inputs){const ch=inputs[0]&&inputs[0][0];if(ch){for(let i=0;i<ch.length;i++){this.buf[this.n++]=ch[i];
  if(this.n===4096){this.port.postMessage(this.buf,[this.buf.buffer]);this.buf=new Float32Array(4096);this.n=0;}}}return true;}}
registerProcessor('vetella-tap',VetellaTap);`;
export const constraints={audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:false,
  sampleRate:{ideal:48000},sampleSize:{ideal:24},voiceIsolation:false}};

export function supported(){
  return Boolean(navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext)&&window.isSecureContext);
}
export async function openMicrophone(){
  const stream=await navigator.mediaDevices.getUserMedia(constraints);
  const track=stream.getAudioTracks()[0],settings=track?.getSettings?.()??{};
  const Context=window.AudioContext||window.webkitAudioContext;
  let context;
  // Match the microphone's own rate so no browser resampling happens before we store the audio.
  try{context=new Context(settings.sampleRate?{sampleRate:settings.sampleRate,latencyHint:'interactive'}:{latencyHint:'interactive'});}
  catch{context=new Context();}
  if(context.state==='suspended')await context.resume().catch(()=>{});
  const source=context.createMediaStreamSource(stream);
  let node,listeners=new Set();
  const deliver=chunk=>listeners.forEach(f=>f(chunk));
  if(context.audioWorklet){
    const url=URL.createObjectURL(new Blob([tap],{type:'text/javascript'}));
    try{await context.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
    node=new AudioWorkletNode(context,'vetella-tap',{numberOfInputs:1,numberOfOutputs:1,channelCount:1,channelCountMode:'explicit'});
    node.port.onmessage=e=>deliver(e.data);
  }else{ // Older Safari
    node=context.createScriptProcessor(4096,1,1);
    node.onaudioprocess=e=>deliver(new Float32Array(e.inputBuffer.getChannelData(0)));
  }
  // Keep the graph running without sending the microphone to the speakers.
  const mute=context.createGain();mute.gain.value=0;
  source.connect(node);node.connect(mute);mute.connect(context.destination);
  const processing=['echoCancellation','noiseSuppression','autoGainControl'].some(k=>settings[k]===true);
  return {
    rate:context.sampleRate,processing,label:track?.label||'',
    listen(f){listeners.add(f);return ()=>listeners.delete(f);},
    // Collects audio until stop() is called; onChunk sees each 4096-sample block for the meter and timer.
    record(onChunk){
      const chunks=[];let on=true;
      const off=this.listen(c=>{if(on){chunks.push(c);onChunk?.(c,chunks.length*4096/context.sampleRate);}});
      return {stop(){on=false;off();return chunks;}};
    },
    async close(){
      listeners.clear();
      try{source.disconnect();node.disconnect();mute.disconnect();}catch{}
      stream.getTracks().forEach(t=>t.stop());
      await context.close().catch(()=>{});
    },
    alive:()=>track?.readyState==='live'&&context.state!=='closed'
  };
}
// Level of one block in dBFS (root mean square) and its peak, for the live meter.
export function level(chunk){
  let sum=0,peak=0;
  for(let i=0;i<chunk.length;i++){const a=Math.abs(chunk[i]);sum+=a*a;if(a>peak)peak=a;}
  const rms=Math.sqrt(sum/Math.max(1,chunk.length));
  return {db:rms>0?20*Math.log10(rms):-120,peak};
}
// Keeps the phone screen on while recording; phones that lock the screen stop the microphone.
export async function keepAwake(){
  try{const lock=await navigator.wakeLock?.request('screen');return ()=>lock?.release().catch(()=>{});}
  catch{return ()=>{};}
}
// Uploads straight to storage through the signed link, reporting progress. Retries brief network failures.
export function upload(url,headers,blob,onProgress){
  const attempt=()=>new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('PUT',url);
    Object.entries(headers||{}).forEach(([k,v])=>xhr.setRequestHeader(k,v));
    xhr.upload.onprogress=e=>e.lengthComputable&&onProgress?.(e.loaded/e.total);
    xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Object.assign(Error('Upload failed ('+xhr.status+')'),{retry:xhr.status>=500}));
    xhr.onerror=()=>reject(Object.assign(Error('The connection dropped while sending.'),{retry:true}));
    xhr.ontimeout=xhr.onerror;xhr.timeout=10*60000;
    xhr.send(blob);
  });
  return (async()=>{
    for(let n=0;;n++){
      try{return await attempt();}
      catch(e){if(!e.retry||n>=2)throw e;await new Promise(r=>setTimeout(r,2000*(n+1)));}
    }
  })();
}
