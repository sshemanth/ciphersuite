import type { Express, RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createId } from './db';
import { isInternalRole } from './app';
import type { RCMessage, RCRoom } from '../src/utils/rocketChatFullClient';

export function registerTeamChat(app: Express, db: DatabaseSync, auth: RequestHandler) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS team_chat_rooms (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS team_chat_rooms_company ON team_chat_rooms(company_id);
    CREATE TABLE IF NOT EXISTS team_chat_messages (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, room_id TEXT NOT NULL REFERENCES team_chat_rooms(id) ON DELETE CASCADE, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS team_chat_messages_room ON team_chat_messages(company_id, room_id);
    CREATE TABLE IF NOT EXISTS team_chat_preferences (company_id TEXT NOT NULL, user_id TEXT NOT NULL, room_id TEXT NOT NULL, starred INTEGER NOT NULL, PRIMARY KEY(company_id,user_id,room_id));
    CREATE TABLE IF NOT EXISTS team_chat_presence (company_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(company_id,user_id));
    CREATE TABLE IF NOT EXISTS team_chat_typing (company_id TEXT NOT NULL, room_id TEXT NOT NULL, user_id TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(company_id,room_id,user_id));
    CREATE TABLE IF NOT EXISTS team_chat_files (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, room_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, content BLOB NOT NULL);
  `);
  const notificationColumns = db.prepare('PRAGMA table_info(notifications)').all() as {name:string}[];
  for (const column of ['chat_room_id', 'chat_message_id']) {
    if (!notificationColumns.some(c => c.name === column)) db.exec(`ALTER TABLE notifications ADD COLUMN ${column} TEXT`);
  }
  app.use('/api/team-chat', auth, (req, res, next) => {
    if (!isInternalRole(req.auth!.user.role)) { res.status(403).json({error:'Team chat is available to internal company members only.'}); return; }
    res.setHeader('Cache-Control','no-store'); next();
  });
  const roomFor = (company: string, user: string, id: string): RCRoom | undefined => {
    const row = db.prepare('SELECT data FROM team_chat_rooms WHERE company_id=? AND id=?').get(company,id) as {data:string}|undefined;
    if (!row) return;
    const room = JSON.parse(row.data) as RCRoom;
    return room.t === 'c' || room.uids?.includes(user) ? room : undefined;
  };
  app.get('/api/team-chat/files/:id', (req,res) => {
    const {company,user}=req.auth!;
    const file=db.prepare('SELECT * FROM team_chat_files WHERE company_id=? AND id=?').get(company.id,req.params.id) as any;
    if (!file || !roomFor(company.id,user.id,file.room_id)) {res.sendStatus(404);return;}
    res.setHeader('Content-Type',file.mime);
    res.setHeader('Content-Disposition',`attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.setHeader('X-Content-Type-Options','nosniff'); res.send(Buffer.from(file.content));
  });
  app.post('/api/team-chat/:action', (req,res) => {
    const {company,user}=req.auth!; const c=company.id, u=user.id, b=req.body || {}, action=req.params.action;
    const fail=(status:number,error:string)=>res.status(status).json({error});
    const saveRoom=(r:RCRoom)=>db.prepare('INSERT INTO team_chat_rooms(id,company_id,data) VALUES(?,?,?)').run(r._id,c,JSON.stringify(r));
    const saveMessage=(m:RCMessage)=>db.prepare('INSERT INTO team_chat_messages(id,company_id,room_id,data) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE team_chat_messages.company_id=excluded.company_id').run(m._id,c,m.rid,JSON.stringify(m));
    const members=db.prepare('SELECT id,email,full_name,role FROM users WHERE company_id=?').all(c) as any[];
    const internal=members.filter(x=>isInternalRole(x.role));
    const profile=(x:any)=>({_id:x.id,username:x.email,name:x.full_name,status:'offline'});
    const generalId=`general-${c}`;
    if(!db.prepare('SELECT id FROM team_chat_rooms WHERE company_id=? AND id=?').get(c,generalId)) saveRoom({_id:generalId,name:'general',t:'c',topic:'Company-wide conversation'});
    if(action==='rooms') {
      const rooms=(db.prepare('SELECT data FROM team_chat_rooms WHERE company_id=? ORDER BY rowid').all(c) as {data:string}[]).map(x=>JSON.parse(x.data) as RCRoom).filter(r=>r.t==='c'||r.uids?.includes(u));
      const stars=db.prepare('SELECT room_id FROM team_chat_preferences WHERE company_id=? AND user_id=? AND starred=1').all(c,u) as any[];
      return res.json({rooms:rooms.map(r=>{const unread=(db.prepare("SELECT COUNT(*) AS count FROM notifications WHERE company_id=? AND user_id=? AND chat_room_id=? AND is_read=0").get(c,u,r._id) as {count:number}).count;const other=internal.find(x=>r.t==='d'&&r.uids?.includes(x.id)&&x.id!==u);return {...r,unread,alert:unread>0,userCount:r.t==='c'?internal.length:r.uids?.length,isStarred:stars.some(s=>s.room_id===r._id),...(other?{name:other.email,fname:other.full_name,dmUserId:other.id}:{})};})});
    }
    if(action==='users') {
      const presence=db.prepare('SELECT user_id,status,seen FROM team_chat_presence WHERE company_id=?').all(c) as any[];
      return res.json({users:internal.map(x=>{const p=presence.find(p=>p.user_id===x.id);return {...profile(x),status:p&&p.seen>Date.now()-15000?p.status:'offline'};})});
    }
    if(action==='status') {if(!['online','away','busy','offline'].includes(b.status)) return fail(400,'Invalid status.');db.prepare('INSERT INTO team_chat_presence VALUES(?,?,?,?) ON CONFLICT(company_id,user_id) DO UPDATE SET status=excluded.status,seen=excluded.seen').run(c,u,b.status,Date.now());return res.json({});}
    if(action==='create'||action==='dm') {
      let r:RCRoom;
      if(action==='dm') {const target=internal.find(x=>x.email===b.username);if(!target||target.id===u)return fail(400,'Choose another company member.');const ids=[u,target.id].sort();const id=`dm-${c}-${ids.join('-')}`;r=roomFor(c,u,id)!;if(r)return res.json({room:r});r={_id:id,name:target.email,fname:target.full_name,t:'d',uids:ids,dmUserId:target.id};}
      else {if(typeof b.name!=='string'||! /^[a-z0-9_-]{1,80}$/.test(b.name))return fail(400,'Channel names must contain 1–80 letters, numbers, underscores or hyphens.');const requested=Array.isArray(b.members)?b.members:[];if(requested.some((id:string)=>!internal.some(x=>x.id===id)))return fail(400,'Invalid channel member.');r={_id:createId('room'),name:b.name,t:b.private?'p':'c',uids:[u,...requested],topic:String(b.topic||'').slice(0,500)};}
      saveRoom(r);return res.json({room:r});
    }
    let message:RCMessage|undefined;
    if(b.messageId){const row=db.prepare('SELECT data FROM team_chat_messages WHERE company_id=? AND id=?').get(c,b.messageId) as any; if(!row)return fail(404,'Message not found.');message=JSON.parse(row.data);}
    const roomId=message?.rid||b.roomId;const room=roomFor(c,u,roomId);
    if(!room)return fail(404,'Room not found.');
    const messages=()=> (db.prepare('SELECT data FROM team_chat_messages WHERE company_id=? AND room_id=? ORDER BY rowid').all(c,roomId) as any[]).map(x=>JSON.parse(x.data) as RCMessage);
    if(action==='read'){db.prepare('UPDATE notifications SET is_read=1 WHERE company_id=? AND user_id=? AND chat_room_id=?').run(c,u,roomId);return res.json({});}
    if(action==='messages')return res.json({messages:messages()});
    if(action==='typing'){db.prepare('INSERT INTO team_chat_typing VALUES(?,?,?,?) ON CONFLICT(company_id,room_id,user_id) DO UPDATE SET expires=excluded.expires').run(c,roomId,u,b.typing?Date.now()+4000:0);return res.json({});}
    if(action==='typers'){const rows=db.prepare('SELECT user_id FROM team_chat_typing WHERE company_id=? AND room_id=? AND user_id<>? AND expires>?').all(c,roomId,u,Date.now()) as any[];return res.json({users:rows.map(r=>internal.find(x=>x.id===r.user_id)?.email).filter(Boolean)});}
    if(action==='star'){db.prepare('INSERT INTO team_chat_preferences VALUES(?,?,?,?) ON CONFLICT(company_id,user_id,room_id) DO UPDATE SET starred=excluded.starred').run(c,u,roomId,b.starred?1:0);return res.json({});}
    if(action==='post'||action==='upload') {
      if(action==='post'&&(typeof b.text!=='string'||!b.text.trim()||b.text.length>10000))return fail(400,'Messages must contain 1–10000 characters.');
      if(b.tmid&&!messages().some(m=>m._id===b.tmid&&!m.tmid))return fail(400,'Thread parent not found in this room.');
      const m:RCMessage={_id:createId('msg'),rid:roomId,msg:action==='post'?b.text.trim():String(b.name||'File'),ts:new Date().toISOString(),u:{_id:u,username:user.email,name:user.fullName},...(b.tmid?{tmid:b.tmid}:{})};
      if(action==='upload') {if(typeof b.content!=='string'||b.content.length>700000||typeof b.name!=='string'||b.name.length>200)return fail(400,'Files must be at most 500 KB.');const content=Buffer.from(b.content,'base64');if(content.length>500000)return fail(400,'Files must be at most 500 KB.');const id=createId('file');db.prepare('INSERT INTO team_chat_files VALUES(?,?,?,?,?,?)').run(id,c,roomId,b.name,'application/octet-stream',content);m.attachments=[{title:b.name,title_link:`/api/team-chat/files/${id}`,file_size:content.length,file_type:String(b.mime||'application/octet-stream')}];}
      db.exec('BEGIN');
      try {
        saveMessage(m);
        const insert = db.prepare('INSERT INTO notifications(id,company_id,user_id,title,message,module_key,is_read,created_at,chat_room_id,chat_message_id) VALUES(?,?,?,?,?,?,0,?,?,?)');
        for (const recipient of internal) {
          if (recipient.id === u || (room.t !== 'c' && !room.uids?.includes(recipient.id))) continue;
          const mentioned = m.msg.includes(`@${recipient.email}`);
          insert.run(createId('not'),c,recipient.id,`${mentioned ? 'Mention · ' : ''}${user.fullName} ${room.t==='d'?'sent you a message':`in #${room.name}`}`,m.msg.slice(0,300),'chat',m.ts,roomId,m._id);
        }
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      return res.json({message:m});
    }
    if(!message)return fail(400,'Message required.');
    if(action==='edit'||action==='delete') {if(message.u._id!==u)return fail(403,'Only the author may change a message.');if(action==='delete'){db.prepare('DELETE FROM team_chat_messages WHERE company_id=? AND room_id=? AND (id=? OR json_extract(data,\'$.tmid\')=?)').run(c,roomId,message._id,message._id);return res.json({});}if(typeof b.text!=='string'||!b.text.trim()||b.text.length>10000)return fail(400,'Invalid message text.');message.msg=b.text.trim();message.editedAt=new Date().toISOString();}
    else if(action==='react') {if(typeof b.emoji!=='string'||b.emoji.length>32)return fail(400,'Invalid reaction.');message.reactions||={};const names=message.reactions[b.emoji]?.usernames||[];const next=names.filter(n=>n!==user.email);if(b.react)next.push(user.email);if(next.length)message.reactions[b.emoji]={usernames:next};else delete message.reactions[b.emoji];}
    else if(action==='pin')message.pinned=!!b.pinned;
    else return fail(400,'Unknown chat action.');
    saveMessage(message);return res.json({message});
  });
}
