import {loadCard} from '../server/card-loader.mjs';
import {renderCard} from '../server/render-card.mjs';
export default async function handler(req,res){
 const c=await loadCard(req.query.item,req.query.lang);
 if(!c)return res.status(404).end();
 const image=await renderCard(c);
 res.setHeader('Content-Type','image/jpeg');
 res.setHeader('Cache-Control','public, max-age=120, s-maxage=300');
 return res.status(200).send(image);
}
