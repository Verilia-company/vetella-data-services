import test from 'node:test';
import assert from 'node:assert/strict';
import {chatFile} from '../server/chat-files.mjs';
import handler from '../api/workspace.mjs';
const file={name:'sample.txt',data:'SGk=',mime:'image/png'};
test('chat uploads validate names, size, encoding and photo signatures',()=>{
 assert.equal(chatFile(file).mime,'text/plain');
 assert.equal(chatFile({name:'photo.JPG',data:'/9j/AA=='}).mime,'image/jpeg');
 for(const name of ['../sample.txt','photo.png','app.exe','a.svg','a.pdf','a.zip'])
   assert.throws(()=>chatFile({...file,name}));
 for(const data of ['','!!','AA==',Buffer.alloc(2097153,65).toString('base64')])
   assert.throws(()=>chatFile({...file,data}));
});
test('attachment-only post and authenticated download use discussion permissions',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 process.env.WORKSPACE_DISCUSSIONS='enabled';
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.ok(url.endsWith('/workspace_media'));
   calls.push(JSON.parse(options.body));
   return Response.json({messages:[]});
 });
 async function call(action,input){
   const res={setHeader(){},status(code){this.code=code;return this},json(){return this.code}};
   return handler({method:'POST',headers:{authorization:'Bearer mocksession00000000'},body:{action,input}},res);
 }
 const post={task:'task',parent:'3',text:'',file,visibility:'private'};
 assert.equal(await call('discussion-post',post),200);
 assert.equal(calls[0].reply_to,'3');
 assert.equal(calls[0].private_thread,true);
 assert.equal(calls[0].post_body,file.name);
 assert.equal(calls[0].upload.mime,'text/plain');
 assert.equal(await call('discussion-post',{...post,task:'@community'}),400);
 assert.equal(await call('chat-file',{task:'task'}),400);
 assert.equal(await call('chat-file',{task:'task',id:'4'}),200);
 assert.equal(calls[1].download_id,'4');
 assert.equal(calls[1].upload,null);
 assert.equal(calls.length,2);
});
