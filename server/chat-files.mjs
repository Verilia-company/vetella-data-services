const types = {
  jpg: ['image/jpeg','ffd8ff'], jpeg: ['image/jpeg','ffd8ff'],
  png: ['image/png','89504e470d0a1a0a'], webp: ['image/webp','52494646'],
  pdf: ['application/pdf','255044462d'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document','504b0304'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','504b0304'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation','504b0304'],
  txt: ['text/plain',''], csv: ['text/csv','']
};
export function chatFile(file) {
  const invalid = () => { throw Object.assign(Error('Choose a valid photo, PDF, Office file, TXT or CSV up to 2 MB.'),{status:400}); };
  const {name,data}=file ?? {};
  if(typeof name!=='string'||name.length>120||/[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name) ||
     typeof data!=='string'||!data.length||data.length>2796204) invalid();
  const ext=name.match(/^.+\.([a-z]+)$/i)?.[1].toLowerCase();
  if(!Object.hasOwn(types,ext)) invalid();
  const [mime,signature]=types[ext], bytes=Buffer.from(data,'base64');
  if(bytes.length>2097152||bytes.toString('base64')!==data||
     !bytes.subarray(0,12).toString('hex').startsWith(signature)||
     (ext==='webp' && bytes.toString('ascii',8,12)!=='WEBP')||
     (!signature && (bytes.includes(0)||bytes.toString().includes('\ufffd')))) invalid();
  return {name,mime,data};
}
