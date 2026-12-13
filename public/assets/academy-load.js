// Only for idempotent reads. Never replay edits, enrolments or payments.
export async function readAcademy(load,timeout=16000){
  for(let attempt=0;attempt<2;attempt++){
    let timer;
    try{
      return await Promise.race([load(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('Timed out')),timeout);
      })]);
    }catch(error){
      if(attempt || (error.status>=400 && error.status<500 && error.status!==408) ||
        globalThis.navigator?.onLine===false)throw error;
      await new Promise(resolve=>setTimeout(resolve,450));
    }finally{clearTimeout(timer);}
  }
}

export function reconnect(element,message){
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent=message;
  const button=document.createElement('button');
  button.type='button';
  button.className='button outline';
  button.textContent='Try again';
  const reload=()=>location.reload();
  button.onclick=reload;
  element.append(status,button);
  if(!navigator.onLine)window.addEventListener('online',reload,{once:true});
}
