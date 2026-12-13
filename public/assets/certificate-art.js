import {esc} from './course-view.mjs';

const width=1200,height=848;
const dates=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export const certificateDate=date=>dates.format(new Date(date));

export function certificateArt({name,title,date,id,signer}){
  const label=(value,y,size)=>'<text x="870" y="'+y+'" font-size="'+size+'"'+
    (value.length>30?' textLength="420" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(value)+'</text>';
  const longTitle=title.length>48;
  const split=longTitle?(title.indexOf(' ',Math.floor(title.length/2))):-1;
  const titleLines=split>0?[title.slice(0,split),title.slice(split+1)]:[title];
  const text=(value,y,size,limit)=>'<text x="600" y="'+y+'" font-size="'+size+'"'+
    (value.length>limit?' textLength="920" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(value)+'</text>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 1200 848" role="img" class="certificate-art" aria-label="'+esc('Vetella Academy certificate of completion for '+name+', '+title)+'">'+
    '<rect width="1200" height="848" fill="#101e41"/><rect x="25" y="25" width="1150" height="798" rx="8" fill="#fffdf6"/>'+
    '<rect x="48" y="48" width="1104" height="752" rx="3" fill="none" stroke="#8f722e" stroke-width="2"/>'+
    '<path d="M48 156V48h108M1044 48h108v108M48 692v108h108M1044 800h108V692" fill="none" stroke="#25365a" stroke-width="4"/>'+
    '<g text-anchor="middle" fill="#142548" font-family="Arial, sans-serif">'+
    '<text x="600" y="130" font-size="26" letter-spacing="8" font-weight="bold">VETELLA ACADEMY</text>'+
    '<path d="M540 160h120" stroke="#8f722e" stroke-width="2"/>'+
    '<text x="600" y="230" font-size="51" font-family="Georgia, serif">Certificate of Completion</text>'+
    '<text x="600" y="292" font-size="23" fill="#4b5264">This certifies that</text>'+
    '<g font-family="Georgia, serif" font-style="italic">'+text(name,383,62,29)+'</g>'+
    '<path d="M240 410h720" stroke="#c0a969"/>'+
    '<text x="600" y="455" font-size="22" fill="#4b5264">successfully completed</text>'+
    '<g font-weight="bold">'+titleLines.map((line,i)=>text(line,515+i*48,38,43)).join('')+'</g>'+
    '<text x="600" y="619" font-size="19" fill="#4b5264">Self-paced coursework · Practical assignment · Required assessments</text>'+
    (signer?'<image href="'+esc(signer.signature)+'" x="745" y="628" width="250" height="80"/>'+
      '<path d="M725 710h290" stroke="#8f722e"/>'+label(signer.name,740,21)+label(signer.jobTitle||'Vetella Academy',767,17)+
      '<g transform="translate(-270 0)">':'<g>')+
    '<text x="600" y="691" font-size="21">Issued '+esc(certificateDate(date))+'</text>'+
    '<text x="600" y="747" font-size="14" letter-spacing="1.25" fill="#4b5264">'+esc(id)+'</text></g></g></svg>';
}

function landscapePdf(jpeg,imageWidth,imageHeight){
  const encoder=new TextEncoder(),parts=[],offsets=[];
  let offset=0;
  function append(value){
    const bytes=typeof value==='string'?encoder.encode(value):value;
    parts.push(bytes);offset+=bytes.byteLength;
  }
  function object(number,...values){
    offsets[number]=offset;
    append(number+' 0 obj\n');
    for(const value of values)append(value);
    append('\nendobj\n');
  }
  const stream='q\n842 0 0 595 0 0 cm\n/Certificate Do\nQ\n';
  append('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Certificate 4 0 R >> >> /Contents 5 0 R >>');
  object(4,'<< /Type /XObject /Subtype /Image /Width '+imageWidth+' /Height '+imageHeight+
    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.byteLength+' >>\nstream\n',jpeg,'\nendstream');
  object(5,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  const xref=offset;
  append('xref\n0 6\n0000000000 65535 f \n');
  for(const start of offsets.slice(1))append(String(start).padStart(10,'0')+' 00000 n \n');
  append('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}

export async function downloadCertificate(record){
  const svg=URL.createObjectURL(new Blob([certificateArt(record)],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const image=new Image();
    image.src=svg;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=width*2;
    canvas.height=height*2;
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
    if(!jpeg)throw Error('Could not render the certificate.');
    const pdf=landscapePdf(await jpeg.arrayBuffer(),canvas.width,canvas.height);
    const url=URL.createObjectURL(pdf);
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download='Vetella-'+record.id+'.pdf';
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }finally{URL.revokeObjectURL(svg);}
}
