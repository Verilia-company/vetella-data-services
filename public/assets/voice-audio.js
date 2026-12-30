// Audio for voice profiles: quality measurements and a lossless FLAC encoder for mono 16-bit PCM.
// No browser APIs here, so the same code runs in tests.

// Float samples (-1..1) to 16-bit with triangular dither, which avoids quantisation distortion on quiet passages.
export function toInt16(chunks,random=Math.random){
  const total=chunks.reduce((n,c)=>n+c.length,0),out=new Int16Array(total);
  let i=0;
  for(const c of chunks)for(let j=0;j<c.length;j++){
    const v=Math.round(c[j]*32767+(random()-random()));
    out[i++]=v>32767?32767:v<-32768?-32768:v;
  }
  return out;
}

const db=x=>x>0?20*Math.log10(x):-120;
// Loudness, background noise, clipping and speaking time of a recording, measured in 20 ms frames.
export function analyze(samples,rate){
  const size=Math.max(1,Math.round(rate*.02)),levels=[];
  let peak=0,clipped=0,run=0,clips=0;
  for(let i=0;i<samples.length;i+=size){
    let sum=0;const end=Math.min(samples.length,i+size);
    for(let j=i;j<end;j++){
      const a=Math.abs(samples[j]);sum+=a*a;if(a>peak)peak=a;
      if(a>=32700){run++;if(run===3)clips++;clipped++;}else run=0;
    }
    levels.push(db(Math.sqrt(sum/(end-i))/32768));
  }
  const sorted=[...levels].sort((a,b)=>a-b),at=p=>sorted[Math.min(sorted.length-1,Math.floor(p*sorted.length))]??-120;
  const noise=at(.1),speech=at(.9),active=levels.filter(l=>l>noise+12).length/Math.max(1,levels.length);
  const round=x=>Math.round(x*10)/10;
  const result={seconds:round(samples.length/rate),peakDb:round(db(peak/32768)),speechDb:round(speech),noiseDb:round(noise),
    snrDb:round(speech-noise),clipped:clips,clippedShare:Math.round(clipped/Math.max(1,samples.length)*1e6)/1e6,speaking:round(active*100)/100};
  return {...result,...grade(result)};
}
// What the person sees, and whether the recording can be sent.
export function grade(q,minSeconds=90){
  const notes=[];
  if(q.seconds<minSeconds)notes.push('Read for at least '+Math.floor(minSeconds/60)+' min '+(minSeconds%60?minSeconds%60+' s':'')+'.');
  if(q.speechDb<-50)notes.push('We could hardly hear you. Hold the phone closer and speak at your normal volume.');
  else if(q.speechDb<-38)notes.push('Your voice is quiet. Move the phone a little closer.');
  if(q.clipped>2||q.peakDb>-0.2&&q.clipped)notes.push('Some words were too loud and distorted. Hold the phone a little further away.');
  if(q.noiseDb>-42)notes.push('There is background noise. A quieter room, with fans and TV off, will sound better.');
  if(q.speaking<.45&&q.seconds>=minSeconds)notes.push('Much of the recording is silence. Read the script steadily from start to end.');
  const blocked=q.seconds<minSeconds||q.speechDb<-50;
  const label=blocked?'Not ready':q.snrDb>=35&&!q.clipped&&q.noiseDb<=-50?'Excellent':q.snrDb>=25&&q.clipped<=2?'Good':q.snrDb>=15?'Fair':'Poor';
  return {label,blocked,notes};
}

// ---- FLAC (lossless). Fixed predictors of order 0–4 and partitioned Rice coding, as in the FLAC format specification.
const crc8Table=new Uint8Array(256),crc16Table=new Uint16Array(256);
for(let i=0;i<256;i++){
  let c=i;for(let j=0;j<8;j++)c=c&0x80?((c<<1)^0x07)&0xff:(c<<1)&0xff;crc8Table[i]=c;
  let d=i<<8;for(let j=0;j<8;j++)d=d&0x8000?((d<<1)^0x8005)&0xffff:(d<<1)&0xffff;crc16Table[i]=d;
}
class BitWriter{
  constructor(size){this.buf=new Uint8Array(size);this.pos=0;this.acc=0;this.n=0;}
  grow(extra){
    if(this.pos+extra<=this.buf.length)return;
    const next=new Uint8Array(Math.max(this.buf.length*2,this.pos+extra+65536));next.set(this.buf.subarray(0,this.pos));this.buf=next;
  }
  write(value,bits){ // up to 24 bits per call
    this.acc=(this.acc<<bits)|(value&((1<<bits)-1));this.n+=bits;
    if(this.n>=8){
      this.grow(4);
      while(this.n>=8){this.n-=8;this.buf[this.pos++]=(this.acc>>>this.n)&0xff;}
      this.acc&=(1<<this.n)-1;
    }
  }
  zeros(count){while(count>24){this.write(0,24);count-=24;}if(count)this.write(0,count);}
  align(){if(this.n)this.write(0,8-this.n);}
  bytes(){this.align();return this.buf.slice(0,this.pos);}
}
function crc8(buf,from,to){let c=0;for(let i=from;i<to;i++)c=crc8Table[c^buf[i]];return c;}
function crc16(buf,from,to){let c=0;for(let i=from;i<to;i++)c=((c<<8)^crc16Table[(c>>8)^buf[i]])&0xffff;return c;}
function utf8Number(w,n){
  if(n<0x80){w.write(n,8);return;}
  const count=n<0x800?2:n<0x10000?3:n<0x200000?4:n<0x4000000?5:6;
  const lead=(0xff00>>count)&0xff;
  w.write(lead|(n>>>(6*(count-1))),8);
  for(let k=count-2;k>=0;k--)w.write(0x80|((n>>>(6*k))&0x3f),8);
}
const zig=r=>r>=0?r*2:-r*2-1;
function residuals(x,from,size,order,out){
  for(let i=order;i<size;i++){
    const s=from+i;let r;
    switch(order){
      case 0:r=x[s];break;
      case 1:r=x[s]-x[s-1];break;
      case 2:r=x[s]-2*x[s-1]+x[s-2];break;
      case 3:r=x[s]-3*x[s-1]+3*x[s-2]-x[s-3];break;
      default:r=x[s]-4*x[s-1]+6*x[s-2]-4*x[s-3]+x[s-4];
    }
    out[i-order]=r;
  }
  return size-order;
}
// Best Rice parameter and size in bits for a run of residuals.
function riceCost(sum,count){
  if(!count)return {k:0,bits:0};
  let best=null;
  const guess=Math.max(0,Math.floor(Math.log2(Math.max(1,sum/count))));
  for(let k=Math.max(0,guess-1);k<=Math.min(30,guess+1);k++){
    const bits=count*(k+1)+Math.floor(sum/2**k);
    if(!best||bits<best.bits)best={k,bits};
  }
  return best;
}
function planPartitions(res,count,size,order,sums){
  sums[0]=0;for(let i=0;i<count;i++)sums[i+1]=sums[i]+zig(res[i]);
  let best=null;
  for(let p=0;p<=8;p++){
    if(size%(1<<p)||(size>>p)<=order)break;
    const parts=1<<p,len=size>>p,params=[];let bits=0,at=0;
    for(let q=0;q<parts;q++){
      const n=q?len:len-order,c=riceCost(sums[at+n]-sums[at],n);
      params.push(c.k);bits+=5+c.bits;at+=n;
    }
    if(!best||bits<best.bits)best={p,params,bits};
  }
  return best;
}
function subframe(w,x,from,size,scratch){
  let same=true;for(let i=1;i<size&&same;i++)same=x[from+i]===x[from];
  if(same){w.write(0,8);w.write(x[from]&0xffff,16);return;}
  let best=null;
  for(let order=0;order<=4&&order<size;order++){
    const count=residuals(x,from,size,order,scratch[order]);
    const plan=planPartitions(scratch[order],count,size,order,scratch.sums);
    if(!plan)continue;
    const bits=16*order+6+plan.bits;
    if(!best||bits<best.bits)best={order,plan,bits};
  }
  if(!best||best.bits>=16*size){ // Verbatim when prediction does not help.
    w.write(2,8);for(let i=0;i<size;i++)w.write(x[from+i]&0xffff,16);return;
  }
  const {order,plan}=best,res=scratch[order];
  w.write((8+order)<<1,8);
  for(let i=0;i<order;i++)w.write(x[from+i]&0xffff,16);
  w.write(1,2);w.write(plan.p,4); // Rice coding with 5-bit parameters
  const len=size>>plan.p;let at=0;
  plan.params.forEach((k,q)=>{
    w.write(k,5);
    const n=q?len:len-order,mask=(1<<k)-1;
    for(let i=0;i<n;i++){
      const u=zig(res[at+i]);
      w.zeros(Math.floor(u/2**k));w.write(1,1);
      if(k)w.write(u&mask,k);
    }
    at+=n;
  });
}
// Encode mono 16-bit samples. Yields to the page between frames so the screen stays responsive.
export async function encodeFlac(samples,rate,{block=4096,onProgress,pause=()=>new Promise(r=>setTimeout(r))}={}){
  if(!(samples instanceof Int16Array))throw Error('FLAC needs 16-bit samples');
  if(!Number.isInteger(rate)||rate<1||rate>655350)throw Error('Unsupported sample rate');
  const total=samples.length,w=new BitWriter(Math.max(65536,total*2+1024));
  const scratch=[0,1,2,3,4].map(()=>new Int32Array(block));scratch.sums=new Float64Array(block+1);
  [0x66,0x4c,0x61,0x43].forEach(b=>w.write(b,8)); // "fLaC"
  w.write(1,1);w.write(0,7);w.write(34,24); // last metadata block: STREAMINFO, 34 bytes
  const min=Math.min(block,Math.max(16,total));
  w.write(min,16);w.write(Math.max(min,block),16);w.write(0,24);w.write(0,24);
  w.write(rate>>>4,16);w.write(rate&15,4);w.write(0,3);w.write(15,5); // 1 channel, 16 bits
  w.write(Math.floor(total/2**24),12);w.write(total%2**24,24);
  for(let i=0;i<16;i++)w.write(0,8); // MD5 left unset
  let frame=0;
  for(let from=0;from<total;from+=block,frame++){
    const size=Math.min(block,total-from),start=w.pos;
    w.write(0x3ffe,14);w.write(0,2);
    w.write(size===4096?12:7,4);w.write(0,4);w.write(0,4);w.write(4,3);w.write(0,1);
    utf8Number(w,frame);
    if(size!==4096)w.write(size-1,16);
    w.write(crc8(w.buf,start,w.pos),8);
    subframe(w,samples,from,size,scratch);
    w.align();
    w.write(crc16(w.buf,start,w.pos),16);
    if(frame%48===47){onProgress?.(from/total);await pause();}
  }
  onProgress?.(1);
  return w.bytes();
}
