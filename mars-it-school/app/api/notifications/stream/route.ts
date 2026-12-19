import pg from 'pg';
import { getSessionUser } from '@/lib/session';
import { liveNotifications } from '@/lib/notifications';

type Listeners=Map<string,Set<()=>void>>;
const shared=globalThis as typeof globalThis & {marsNoticeListen?:{listeners:Listeners;client:pg.Client|null}};
const state=shared.marsNoticeListen??={listeners:new Map(),client:null};
function watch(userId:string,listener:()=>void){
  let group=state.listeners.get(userId);
  if(!group){group=new Set();state.listeners.set(userId,group);}
  group.add(listener);
  if(!state.client&&process.env.DATABASE_URL){
    const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:3000});
    state.client=client;
    const reset=()=>{if(state.client===client)state.client=null;void client.end().catch(()=>undefined);};
    client.on('error',reset);
    client.on('notification',message=>{for(const callback of state.listeners.get(message.payload??'')??[])callback();});
    void client.connect().then(()=>client.query('LISTEN mars_notifications')).catch(reset);
  }
  return ()=>{group?.delete(listener);if(!group?.size)state.listeners.delete(userId);};
}
export async function GET(request:Request){
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  const input=request.headers.get('last-event-id')??new URL(request.url).searchParams.get('cursor')??'';
  let cursor=/^\d{1,18}$/.test(input)?BigInt(input):undefined;
  const encoder=new TextEncoder();
  let stop:(()=>void)|undefined;
  const body=new ReadableStream<Uint8Array>({
    start(controller){
      let previous='', running=false, pending=false, closed=false;
      let unwatch=()=>{};
      const interval=setInterval(()=>void tick(),2200);
      const timeout=setTimeout(()=>stop?.(),26_000);
      stop=()=>{
        if(closed)return;
        closed=true;clearInterval(interval);clearTimeout(timeout);unwatch();
        request.signal.removeEventListener('abort',stop!);
        try{controller.close();}catch{/* Request already closed. */}
      };
      async function tick(){
        if(closed)return;
        if(running){pending=true;return;}
        running=true;
        try{
          const next=await liveNotifications(user!.id,user!.role,cursor);
          if(closed)return;
          cursor=BigInt(next.cursor);
          const data=JSON.stringify(next);
          if(data!==previous){
            controller.enqueue(encoder.encode('id: '+next.cursor+'\ndata: '+data+'\n\n'));
            previous=data;
          }
          if(next.more)pending=true;
        }catch{stop?.();}
        finally{running=false;if(pending&&!closed){pending=false;queueMicrotask(()=>void tick());}}
      }
      if(request.signal.aborted){stop();return;}
      controller.enqueue(encoder.encode('retry: 850\n\n'));
      request.signal.addEventListener('abort',stop,{once:true});
      unwatch=watch(user.id,()=>void tick());
      void tick();
    },
    cancel(){stop?.();},
  });
  return new Response(body,{headers:{'Content-Type':'text/event-stream; charset=utf-8',
    'Cache-Control':'private, no-cache, no-store, no-transform','X-Accel-Buffering':'no'}});
}
