'use strict';
// Only the public ciphertext at this game's root. No music, fragments, or decoded assets.
const root=self.registration.scope,bucket='starletters-html-v1:'+root;
async function refresh(response){
 if(response.status!==200||response.redirected||!response.headers.get('content-type')?.includes('text/html'))throw Error('unavailable');
 const bytes=await response.arrayBuffer();
 const end=new TextDecoder().decode(bytes.slice(-100));
 if(!end.trim().endsWith('</html>'))throw Error('incomplete');
 const headers=new Headers(response.headers);
 for(const item of ['content-encoding','content-length','transfer-encoding'])headers.delete(item);
 const result=new Response(bytes,{headers});
 try{await (await caches.open(bucket)).put(root,result.clone())}catch{}
 return result;
}
const load=(cache,signal)=>fetch(root,{cache,signal,referrerPolicy:'no-referrer',redirect:'error'});
async function updateCache(mode){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),20000);
 try{return await refresh(await load(mode,controller.signal))}
 finally{clearTimeout(timer)}
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 try{await updateCache('force-cache')}catch{}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
let refreshing;
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.mode!=='navigate'||request.method!=='GET'||url.origin+url.pathname!==root||url.search&&!/^\?v=[a-f0-9]{6,40}$/i.test(url.search))return;
 const saved=caches.match(root,{cacheName:bucket}).catch(()=>null);
 const result=saved.then(cached=>{
  if(!cached){
   const fresh=load('default');
   return {answer:fresh,work:fresh.then(r=>refresh(r.clone()))};
  }
  if(!refreshing)refreshing=updateCache('no-cache').finally(()=>{refreshing=null});
  const update=refreshing.then(r=>r.clone());
  const fallback=new Promise(resolve=>setTimeout(()=>resolve(cached),1000));
  return {answer:Promise.race([update.catch(()=>cached),fallback]),work:update};
 });
 event.waitUntil(result.then(r=>r.work).catch(()=>{}));
 event.respondWith(result.then(r=>r.answer));
});
