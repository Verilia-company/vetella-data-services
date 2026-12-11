import {verifyCertificate} from '../server/certificates.mjs';

export default function handler(req,res){
  if(process.env.VERCEL_ENV==="preview")return res.status(403).json({error:"Design preview only."});
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'GET required.'});
  }
  const proof=new URL(req.url,'https://vetelladata.com').searchParams.get('proof');
  const certificate=verifyCertificate(proof);
  return certificate?res.status(200).json(certificate):res.status(404).json({error:'This certificate could not be verified.'});
}
