import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, hashPassword } from './db';
import { seedDemoData } from './seed';
import { createApp } from './app';
import { registerTestApp, testFetch } from './testSupport';

test('persistent team chat enforces tenant, private room, authorship and file access', async () => {
 const db=openDatabase(':memory:');seedDemoData(db);
 const owner=db.prepare("SELECT * FROM users WHERE email='demo@example.com'").get() as any;
 const password=hashPassword('demo-pass-2468');
 db.prepare('INSERT INTO companies(id,name,slug,created_at) VALUES(?,?,?,?)').run('other-company','Other','chat-other',new Date().toISOString());
 for(const [id,company,email,role] of [['colleague',owner.company_id,'colleague@example.com','staff'],['outsider','other-company','outsider@example.com','admin'],['external',owner.company_id,'buyer-chat@example.com','buyer']])db.prepare('INSERT INTO users(id,company_id,email,password_hash,full_name,role,allowed_modules,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,company,email,password,id,role,'[]',new Date().toISOString());
 let registered=registerTestApp(createApp(db,{authRateLimit:1000}));
 const login=async(email:string)=>{const r=await testFetch(`${registered.baseUrl}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'demo-pass-2468'})});assert.equal(r.status,200);return (r.headers.get('set-cookie')||'').split(';')[0];};
 const call=async(cookie:string,action:string,body:object={})=>testFetch(`${registered.baseUrl}/api/team-chat/${action}`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
 try {
 const a=await login('demo@example.com'),b=await login('colleague@example.com'),x=await login('outsider@example.com'),ext=await login('buyer-chat@example.com');
 assert.equal((await call('','rooms')).status,401);assert.equal((await call(ext,'rooms')).status,403);
 const room=(await (await call(a,'rooms')).json()).rooms[0];
 const message=(await (await call(a,'post',{roomId:room._id,text:'Persist me'})).json()).message;
 assert.equal((await (await call(b,'messages',{roomId:room._id})).json()).messages[0].msg,'Persist me');
 assert.equal((await call(x,'messages',{roomId:room._id})).status,404);
 assert.equal((await call(b,'edit',{messageId:message._id,text:'Stolen'})).status,403);
 assert.equal((await call(b,'delete',{messageId:message._id})).status,403);
 const privateRoom=(await (await call(a,'create',{name:'private',private:true})).json()).room;
 assert.equal((await call(b,'post',{roomId:privateRoom._id,text:'Forbidden'})).status,404);
 assert.equal((await call(a,'post',{roomId:room._id,text:'Reply',tmid:'missing'})).status,400);
 const dm=(await (await call(a,'dm',{username:'colleague@example.com'})).json()).room;
 assert.equal((await call(b,'post',{roomId:dm._id,text:'Hello'})).status,200);
 assert.equal((await call(a,'dm',{username:'outsider@example.com'})).status,400);
 const directory=(await (await call(a,'users')).json()).users;
 assert.ok(directory.some((u:any)=>u._id==='colleague'));assert.ok(!directory.some((u:any)=>u._id==='outsider'||u._id==='external'||u._id==='u-sora'));
 const uploadResponse=await call(a,'upload',{roomId:privateRoom._id,name:'test.txt',content:Buffer.from('hello').toString('base64')}); const uploadBody=await uploadResponse.json(); assert.equal(uploadResponse.status,200,JSON.stringify(uploadBody)); const uploaded=uploadBody.message;
 assert.ok(uploaded, 'upload response must contain message');
 const link=uploaded.attachments[0].title_link;
 assert.equal(await (await testFetch(`${registered.baseUrl}${link}`,{headers:{Cookie:a}})).text(),'hello');
 assert.equal((await testFetch(`${registered.baseUrl}${link}`,{headers:{Cookie:b}})).status,404);
 assert.equal((await call(a,'react',{messageId:message._id,emoji:'👍',react:true})).status,200);
 registered.unregister();registered=registerTestApp(createApp(db,{authRateLimit:1000}));
 const persisted=(await (await call(a,'messages',{roomId:room._id})).json()).messages;
 assert.equal(persisted[0].msg,'Persist me');assert.deepEqual(persisted[0].reactions['👍'].usernames,['demo@example.com']);
 } finally {registered.unregister();db.close();}
});
