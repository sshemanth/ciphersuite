import { openDatabase } from '../../../server/db.ts';
import { seedDemoData } from '../../../server/seed.ts';
import { createApp } from '../../../server/app.ts';
process.env.NODE_ENV='production';
const db=openDatabase(':memory:');seedDemoData(db);
const app=createApp(db,{authRateLimit:2});
function response(){return {statusCode:200,headers:{} as any,body:null as any,setHeader(k:string,v:string){this.headers[k]=v;return this;},status(s:number){this.statusCode=s;return this;},json(v:any){this.body=v;return this;}};}
const login=app._router.stack.find((l:any)=>l.route?.path==='/api/auth/login').route.stack[0].handle;
function attempt(email:string,password:string){const res=response();login({ip:'127.0.0.1',secure:false,body:{email,password},headers:{}},res);return res;}
const success=attempt('demo@example.com','demo-pass-2468');
console.log(JSON.stringify({proof:'production_default_admin',status:success.statusCode,role:success.body.user?.role,company:success.body.company?.id}));
const statuses=[0,1,2].map(()=>attempt('sales@example.com','wrong').statusCode);
console.log(JSON.stringify({proof:'per_identity_only_limit',sameIdentity:statuses,alternateIdentityStatus:attempt('ops@example.com','wrong').statusCode}));
const csrf=app._router.stack.find((l:any)=>l.regexp?.toString().includes('api')&&!l.route).handle;
for(const forwarded of [undefined,'evil.example']){const res=response();let next=false;csrf({method:'POST',headers:{origin:'https://evil.example',host:'suite.example','x-forwarded-host':forwarded}},res,()=>{next=true;});console.log(JSON.stringify({proof:'untrusted_forwarded_host',forwarded:forwarded??null,status:res.statusCode,next}));}

const contact=app._router.stack.find((l:any)=>l.route?.path==='/api/contact').route.stack[0].handle;
const contactRes=response();contact({body:{name:'Real Prospect',email:'prospect@example.net',companyName:'Private Customer',message:'Sensitive acquisition inquiry'},headers:{}},contactRes);
const leaked=db.prepare("SELECT user_id,title,message FROM notifications WHERE user_id='usr-demo-admin' ORDER BY rowid DESC LIMIT 1").get();
console.log(JSON.stringify({proof:'real_inquiry_to_public_demo_admin',contactStatus:contactRes.statusCode,notification:leaked}));

const demoAgain=attempt('demo@example.com','demo-pass-2468');
const notifyRoute=app._router.stack.find((l:any)=>l.route?.path==='/api/notifications').route;
const notifyReq:any={headers:{cookie:demoAgain.headers['Set-Cookie'].split(';')[0]}};
const notifyRes=response();
notifyRoute.stack[0].handle(notifyReq,notifyRes,()=>notifyRoute.stack[1].handle(notifyReq,notifyRes));
console.log(JSON.stringify({proof:'public_demo_reads_real_inquiry',status:notifyRes.statusCode,body:notifyRes.body}));
db.close();

