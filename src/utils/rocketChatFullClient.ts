import { apiRequest } from './apiClient';
export type RCUserStatus = 'online' | 'away' | 'busy' | 'offline';

export interface RCUser {
  _id: string;
  username: string;
  name: string;
  status: RCUserStatus;
  statusText?: string;
  avatarUrl?: string;
  roles?: string[];
}

export interface RCAttachment {
  title: string;
  title_link?: string;
  image_url?: string;
  file_type?: string;
  file_size?: number;
  description?: string;
  file_id?: string;
}

export interface RCReactionItem {
  usernames: string[];
}

export interface RCMessage {
  _id: string;
  rid: string;
  msg: string;
  ts: string;
  u: {
    _id: string;
    username: string;
    name: string;
  };
  tmid?: string;
  tcount?: number;
  tlm?: string;
  replies?: string[];
  reactions?: Record<string, RCReactionItem>;
  pinned?: boolean;
  pinnedAt?: string;
  pinnedBy?: {
    _id: string;
    username: string;
  };
  attachments?: RCAttachment[];
  editedAt?: string;
  editedBy?: {
    _id: string;
    username: string;
  };
  isOptimistic?: boolean;
}

export interface RCRoom {
  _id: string;
  name: string;
  fname?: string;
  t: 'c' | 'p' | 'd'; // c: public channel, p: private group, d: direct message
  topic?: string;
  description?: string;
  userCount?: number;
  uids?: string[];
  usernames?: string[];
  lastMessage?: RCMessage;
  unread?: number;
  alert?: boolean;
  isStarred?: boolean;
  dmUserId?: string;
  dmStatus?: RCUserStatus;
}

export interface RCSubscription {
  _id: string;
  rid: string;
  name: string;
  fname?: string;
  t: 'c' | 'p' | 'd';
  unread: number;
  alert: boolean;
  open: boolean;
  ls?: string;
  isStarred?: boolean;
}

export interface DDPMessageEvent {
  roomId: string;
  message: RCMessage;
  action: 'insert' | 'update' | 'delete';
}

export interface DDPTypingEvent {
  roomId: string;
  username: string;
  isTyping: boolean;
}

export interface DDPUserPresenceEvent {
  userId: string;
  username: string;
  status: RCUserStatus;
  statusText?: string;
}

export type DDPMessageListener = (event: DDPMessageEvent) => void;
export type DDPTypingListener = (event: DDPTypingEvent) => void;
export type DDPPresenceListener = (event: DDPUserPresenceEvent) => void;
export type DDPConnectionListener = (connected: boolean) => void;

// Native, authenticated CipherSuite chat. Polling keeps delivery compatible with existing proxies.
export class RocketChatFullClient {
  private current: RCUser | null = null;
  private scope = '';
  private listeners = new Set<DDPMessageListener>();
  private connections = new Set<DDPConnectionListener>();
  private typing = new Set<DDPTypingListener>();
  private presence = new Set<DDPPresenceListener>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private room = '';
  private snapshot = new Map<string, RCMessage>();
  private generation = 0;
  private busy = false;
  private status: RCUserStatus = 'online';
  private typers = new Set<string>();
  private connected = false;
  public onError: ((error: string) => void) | null = null;
  private async call<T = any>(action: string, body: object = {}): Promise<T> {
    try {
      const result = await apiRequest<T>(`/api/team-chat/${action}`, {method:'POST',body:JSON.stringify(body)});
      this.connected=true; this.connections.forEach(f=>f(true)); return result;
    } catch(error) { this.connected=false;this.connections.forEach(f=>f(false));this.onError?.(error instanceof Error?error.message:'Chat request failed.');throw error; }
  }
  setCurrentUser(user: RCUser, companyId = '') {
    const scope=`${companyId}:${user._id}`;
    if(scope!==this.scope){this.unsubscribeRoom(this.room);this.scope=scope;this.current=user;this.snapshot.clear();this.status='online';}
    this.current=user;
  }
  getCurrentUser(){return this.current;}
  onMessage(f:DDPMessageListener){this.listeners.add(f);return ()=>{this.listeners.delete(f);};}
  onConnectionChange(f:DDPConnectionListener){this.connections.add(f);f(this.connected);return ()=>{this.connections.delete(f);};}
  onTyping(f:DDPTypingListener){this.typing.add(f);return ()=>{this.typing.delete(f);};}
  onPresence(f:DDPPresenceListener){this.presence.add(f);return ()=>{this.presence.delete(f);};}
  async markRoomRead(roomId:string){ await this.call('read',{roomId}); window.dispatchEvent(new Event('chat-read')); }
  async getRooms():Promise<RCRoom[]>{return (await this.call('rooms')).rooms;}
  async getAllUsers():Promise<RCUser[]>{return (await this.call('users')).users;}
  private async all(roomId:string):Promise<RCMessage[]>{const data=await this.call('messages',{roomId});const messages=data.messages as RCMessage[];return messages.map(m=>({...m,tcount:messages.filter(r=>r.tmid===m._id).length}));}
  async getRoomMessages(roomId:string,count=100){return (await this.all(roomId)).filter(m=>!m.tmid).slice(-count);}
  async getThreadMessages(tmid:string){return (await this.all(this.room)).filter(m=>m.tmid===tmid);}
  subscribeRoom(roomId:string){this.unsubscribeRoom(this.room);this.room=roomId;this.snapshot.clear();const gen=this.generation;void this.poll(gen);this.timer=setInterval(()=>void this.poll(gen),2000);return roomId;}
  unsubscribeRoom(_roomId:string){if(this.timer)clearInterval(this.timer);this.timer=null;this.generation++;this.busy=false;this.room='';this.typers.clear();}
  private async poll(gen:number){
    if(this.busy||!this.room||gen!==this.generation)return;this.busy=true;
    const roomId=this.room;
    try {
      const messages=await this.all(roomId);if(gen!==this.generation)return;
      const next=new Map(messages.map(m=>[m._id,m]));
      for(const m of messages){const previous=this.snapshot.get(m._id);if(JSON.stringify(previous)!==JSON.stringify(m))this.listeners.forEach(f=>f({roomId,message:m,action:previous?'update':'insert'}));}
      for(const [id,m] of this.snapshot)if(!next.has(id))this.listeners.forEach(f=>f({roomId,message:m,action:'delete'}));
      this.snapshot=next;
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && document.hasFocus()) await this.markRoomRead(roomId);
      await this.call('status',{status:this.status});
      const users=await this.getAllUsers();if(gen!==this.generation)return;users.forEach(u=>this.presence.forEach(f=>f({userId:u._id,username:u.username,status:u.status})));
      const {users:typers}=await this.call('typers',{roomId});if(gen!==this.generation)return;const current=new Set<string>(typers);for(const username of new Set([...this.typers,...current]))this.typing.forEach(f=>f({roomId,username,isTyping:current.has(username)}));this.typers=current;
    }catch{/* call reports connection and error state */}finally{if(gen===this.generation)this.busy=false;}
  }
  private emit(message:RCMessage,action:'insert'|'update'='insert'){if(message.rid===this.room)this.snapshot.set(message._id,message);this.listeners.forEach(f=>f({roomId:message.rid,message,action}));return message;}
  async postMessage(roomId:string,text:string,tmid?:string){return this.emit((await this.call('post',{roomId,text,tmid})).message);}
  async updateMessage(roomId:string,messageId:string,text:string){return this.emit((await this.call('edit',{roomId,messageId,text})).message,'update');}
  async deleteMessage(roomId:string,messageId:string){await this.call('delete',{roomId,messageId});this.snapshot.delete(messageId);this.listeners.forEach(f=>f({roomId,message:{_id:messageId,rid:roomId} as RCMessage,action:'delete'}));}
  async setReaction(emoji:string,messageId:string,react=true){this.emit((await this.call('react',{messageId,emoji,react})).message,'update');}
  async pinMessage(messageId:string){this.emit((await this.call('pin',{messageId,pinned:true})).message,'update');}
  async unpinMessage(messageId:string){this.emit((await this.call('pin',{messageId,pinned:false})).message,'update');}
  async starRoom(roomId:string,starred:boolean){await this.call('star',{roomId,starred});}
  async setStatus(status:RCUserStatus){this.status=status;await this.call('status',{status});}
  sendTyping(roomId:string,_username:string,typing:boolean){if(roomId)void this.call('typing',{roomId,typing}).catch(()=>{});}
  async createChannel(name:string,members:string[]=[],isPrivate=false,topic=''):Promise<RCRoom>{return (await this.call('create',{name,members,private:isPrivate,topic})).room;}
  async createPrivateGroup(name:string,members:string[]=[],_readOnly?:boolean,_customFields?:unknown,extra?:{topic?:string}){return this.createChannel(name,members,true,extra?.topic);}
  async createDirectMessage(username:string):Promise<RCRoom>{return (await this.call('dm',{username})).room;}
  async uploadFile(roomId:string,file:File,_description='',onProgress?:(pct:number)=>void):Promise<RCMessage>{
    if(file.size>500000)throw new Error('Files must be at most 500 KB.');
    const content=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Unable to read file.'));reader.readAsDataURL(file);});
    const result=await this.call('upload',{roomId,name:file.name,mime:file.type,content});onProgress?.(100);return this.emit(result.message);
  }
}
export const rocketChatClient = new RocketChatFullClient();
export const rcClient = rocketChatClient;
