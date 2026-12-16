// Local HTTP sender -> Socket.IO receiver. Never opens the project's database.
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { createContext } from '../server/context';
import { apiRouter } from '../server/api';
import { tokenKey } from '../server/auth';
import { setupRealtime } from '../server/realtime';
import type { Database } from '../server/store';
import { benchStore } from './bench-store';
const app = express();
const http = createServer(app);
const sockets = new Server(http);
const token = 'a'.repeat(64), other = 'b'.repeat(64);
const time = '2026-01-01T00:00:00.000Z';
const db: Database = {
  users: ['a','b'].map(id => ({ id, name:id, email:id+'@example.test', preferredStatus:'online', showOnline:true, role:'student' })),
  calls: [], notifications: [], sessions: {[tokenKey(token)]:'a',[tokenKey(other)]:'b'},
  conversations: Array.from({length:100},(_,i)=>({id:String(i), type:'direct',name:String(i),createdAt:time,updatedAt:time,
    members:['a','b'].map(userId=>({userId, role:'member',joinedAt:time}))})),
  messages: Array.from({length:50000},(_,i)=>({id:String(i),conversationId:String(i%100),senderId:'a',type:'text',content:'Test',createdAt:time,deliveredTo:['b']})),
};
const ctx = createContext(sockets,benchStore(db));
setupRealtime(ctx);
app.use(express.json());
app.use('/api',apiRouter(ctx,'.'));
http.listen(0,'127.0.0.1');
await once(http,'listening');
const address = http.address();
if(!address || typeof address === 'string') throw Error('No port');
const base = 'http://127.0.0.1:'+address.port;
const client = io(base,{auth:{token:other},transports:['websocket'],reconnection:false});
try {
  const times:number[] = [];
  await new Promise<void>((resolve,reject)=>{client.once('connect',resolve); client.once('connect_error',reject);});
  for(let i=0;i<110;i++){
    const start=performance.now();
    const received=new Promise<number>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('delivery timeout')),3000);
      client.once('message:new',m=>{
        clearTimeout(timer);
        if(m.content!==String(i))reject(Error('unexpected message'));
        else resolve(performance.now()-start);
      });
    });
    const [ms,res]=await Promise.all([received,fetch(base+'/api/conversations/0/messages',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({content:String(i)})})]);
    if(!res.ok)throw Error('HTTP '+res.status);
    await res.json();
    if(i>=10)times.push(ms);
  }
  times.sort((a,b)=>a-b);
  console.log('HTTP to socket, 100 samples, median ms',((times[49]+times[50])/2).toFixed(3),'p95 ms',times[94].toFixed(3));
} finally {
  client.disconnect();
  await sockets.close();
}
