import sharp from 'sharp';
import {resolve} from 'node:path';
import {artwork} from './project-card.mjs';
import {voiceArtwork} from './voice-card.mjs';
let ready;
export async function renderCard(c){
 ready??=sharp({text:{text:'Vetella',font:'Geist 24',fontfile:resolve('server/card-assets/Geist-Regular.ttf')}}).png().toBuffer();
 await ready;
 return sharp(Buffer.from(c.voice?voiceArtwork(c):artwork(c))).composite([{input:'server/card-assets/mark.png',left:60,top:30,blend:'screen'}]).jpeg({quality:89,mozjpeg:true}).toBuffer();
}
