import {runGuide} from '../server/guide-worker.mjs';
import {runFollowUp,runInterval} from '../server/payment-followup-run.mjs';
import {runPhoneRequests} from '../server/phone-requests.mjs';
import {runOpsJobs} from '../server/ops-checkins.mjs';
import {purgeVoices} from '../server/voice.mjs';
import {database} from '../server/workspace-db.mjs';

// Daily Vercel scheduled job. Workspace requests also start runs, so this covers quiet periods.
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(process.env.VERCEL_ENV==='preview')return res.status(403).json({error:'Design preview only.'});
  if(!process.env.WORKSPACE_SERVICE_KEY)return res.status(503).json({error:'Workspace service is unavailable.'});
  // Vercel sends CRON_SECRET with scheduled calls. Other callers can only start a run that is already due.
  const secret=process.env.CRON_SECRET,scheduled=Boolean(secret)&&req.headers.authorization==='Bearer '+secret;
  try{
    const [result,phones,,ops,voices]=await Promise.all([runFollowUp({minInterval:scheduled?60:runInterval}),runPhoneRequests().catch(e=>console.warn('Phone requests unavailable',e.dbCode||e.status)),runGuide().catch(e=>console.warn('Scheduled guide unavailable',e.dbCode||e.status)),runOpsJobs(),
      purgeVoices(database).catch(e=>console.warn('Voice cleanup unavailable',e.dbCode||e.status))]);
    return res.status(200).json(scheduled?{...result,phones,ops,voices}:{ok:true});
  }catch(error){
    console.error('Payment follow-up failed',error.status??'',error.dbCode??error.message);
    return res.status(503).json({error:'Payment follow-up failed.'});
  }
}
