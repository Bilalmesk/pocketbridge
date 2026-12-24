import {createHandler,d1,headers,readBody} from "./worker.js";
import {liveApi} from "./live.js";
import {assets} from "./assets.generated.js";
const rateSql="INSERT INTO rate_windows (window,key,count) VALUES (?,?,1) ON CONFLICT(window,key) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count";
async function digest(str){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(str))),x=>x.toString(16).padStart(2,"0")).join("")}
export async function allow(db,request,path,time=Date.now()){
 const window=Math.floor(time/60000),category=path==="/api/drop"||path.endsWith("/create")||path.endsWith("/claim")?"send":"read";
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 const key=await digest("pocketbridge-rate/"+window+"/"+category+"/"+ip);
 const global=await db.prepare(rateSql).bind(window,"global:"+category,category==="send"?200:500).first();
 if(!global)return false;
 const result=await db.prepare(rateSql).bind(window,key,category==="send"?10:120).first();
 if(!result)return false;
 await db.batch([db.prepare("DELETE FROM rate_windows WHERE window < ?").bind(window-1),db.prepare("DELETE FROM drops WHERE expires <= ?").bind(time),db.prepare("DELETE FROM live_transfers WHERE expires <= ?").bind(time)]);
 return true;
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path.startsWith("/api/")){
   const origin=req.headers.get("origin"), allowed=origin===new URL(req.url).origin||origin==="https://bilalmesk.github.io";
   const cors=allowed?{"access-control-allow-origin":origin,"vary":"Origin","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Content-Type","access-control-max-age":"300"}:{};
   const respond=(body,status)=>new Response(JSON.stringify(body),{status,headers:{...headers,...cors,"content-type":"application/json"}});
   if(!allowed)return respond({error:"Origin refused"},403);
   if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{...headers,...cors}});
   if(path.startsWith("/api/live/")){
    if(req.method!=="POST")return respond({error:"POST required"},405);
    if(!(req.headers.get("content-type")||"").startsWith("application/json"))return respond({error:"JSON required"},415);
    try{
     if(!await allow(env.DB,req,path))return respond({error:"Too many requests. Try shortly."},429);
     let b;try{b=await readBody(req)}catch{return respond({error:"Invalid or oversized request"},400)}
     const result=await liveApi(env.DB,path.slice(10),b);return respond(result.body,result.status);
    }catch{return respond({error:"Relay temporarily unavailable"},503)}
   }
   const r=await createHandler(d1(env.DB),{allow:(request,p)=>allow(env.DB,request,p),originAllowed:()=>true})(req);
   const h=new Headers(r.headers);for(const [k,v] of Object.entries(cors))h.set(k,v);
   return new Response(r.body,{status:r.status,headers:h});
  }
  const item=assets[path];
  if(!item)return new Response("Not found",{status:404,headers});
  if(!["GET","HEAD"].includes(req.method))return new Response("Method not allowed",{status:405,headers});
  return new Response(req.method==="HEAD"?null:item.body,{headers:{...headers,"content-type":item.mime}});
 }
};
