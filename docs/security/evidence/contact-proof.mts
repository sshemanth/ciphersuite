import { createApp } from '../../../server/app.ts';
import { openDatabase } from '../../../server/db.ts';
const db=openDatabase(':memory:');const app=createApp(db,{authRateLimit:1});
const layers=(app as any)._router.stack;
const layer=layers.find((l:any)=>l.route?.path==='/api/contact');
const handler=layer.route.stack[0].handle;
const codes:number[]=[];
for(let i=0;i<35;i++){
let code=200;const res={status(c:number){code=c;return this},json(v:any){codes.push(code);return this}};
handler({body:{name:'Proof',email:'proof@example.invalid',message:'x'.repeat(10000)}},res);
}
console.log(JSON.stringify({routeHandlers:layer.route.stack.length,all35Accepted:codes.every(c=>c===201),counts:db.prepare('SELECT COUNT(*) as count, SUM(length(message)) as stored_message_chars FROM contact_inquiries').get()}));
console.log(JSON.stringify(layers.filter((l:any)=>!l.route).map((l:any)=>({name:l.name,path:l.regexp.toString()}))));db.close();
